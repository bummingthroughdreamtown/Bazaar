#!/usr/bin/env python3
"""Publish a Mozilla-signed Bazaar XPI, then advertise it to installed Firefoxes."""
import argparse
import hashlib
import json
import os
import pathlib
import re
import subprocess
import tempfile
import zipfile

REPO = "bummingthroughdreamtown/Bazaar"
BRANCH = "main"
ADDON_ID = "{12eb1a83-55e9-45af-a13c-1f879e6b951c}"
UPDATE_URL = f"https://raw.githubusercontent.com/{REPO}/{BRANCH}/updates.json"


def version_tuple(value):
    if not isinstance(value, str) or not re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", value):
        raise ValueError(f"Expected a three-part numeric release version, got {value!r}")
    return tuple(map(int, value.split(".")))


def package_info(path, signed=False):
    with zipfile.ZipFile(path) as z:
        if z.testzip() is not None or len(z.namelist()) != len(set(z.namelist())):
            raise ValueError("Invalid or duplicate ZIP entries")
        manifest = json.loads(z.read("manifest.json"))
        gecko = manifest["browser_specific_settings"]["gecko"]
        if gecko["id"] != ADDON_ID or gecko.get("update_url") != UPDATE_URL:
            raise ValueError("Wrong add-on ID or update URL")
        version_tuple(manifest["version"])
        if signed:
            names = {n.lower() for n in z.namelist()}
            if not {"meta-inf/mozilla.rsa", "meta-inf/mozilla.sf"} <= names:
                raise ValueError("Mozilla signature files missing; do not publish an unsigned ZIP")
        contents = {n: z.read(n) for n in z.namelist()
                    if not n.upper().startswith("META-INF/") and not n.endswith("/")}
        return manifest["version"], contents


def prepare(unsigned, signed, output):
    version, contents = package_info(unsigned)
    signed_version, signed_contents = package_info(signed, signed=True)
    if version != signed_version or contents != signed_contents:
        raise ValueError("Signed XPI does not match the tested unsigned build")
    filename = f"Bazaar-firefox-v{version}.xpi"
    output.mkdir(parents=True, exist_ok=True)
    artifact = output / filename
    artifact.write_bytes(signed.read_bytes())
    digest = hashlib.sha256(artifact.read_bytes()).hexdigest()
    manifest = {"addons": {ADDON_ID: {"updates": [{
        "version": version,
        "update_link": f"https://github.com/{REPO}/releases/download/v{version}/{filename}",
        "update_hash": f"sha256:{digest}",
    }]}}}
    return version, artifact, manifest


def gh(*args, allow_missing=False, body=None):
    cmd = subprocess.run(["gh", *args], input=json.dumps(body) if body is not None else None,
                         text=True, capture_output=True)
    if cmd.returncode:
        if allow_missing and "(HTTP 404)" in cmd.stderr:
            return None
        raise RuntimeError(f"GitHub command failed: {cmd.stderr.strip()}")
    return cmd.stdout


def api(path, allow_missing=False):
    result = gh("api", path, allow_missing=allow_missing)
    return json.loads(result) if result is not None else None


def current_update(expected_version):
    import base64
    record = api(f"repos/{REPO}/contents/updates.json?ref={BRANCH}", allow_missing=True)
    if record is None:
        return None, None
    current = json.loads(base64.b64decode(record["content"]))
    updates = current["addons"].get(ADDON_ID, {}).get("updates", [])
    # Don't erase a different add-on's manifest or roll back a newer release.
    if set(current["addons"]) - {ADDON_ID}:
        raise ValueError("Update repository contains another add-on")
    if any(version_tuple(u["version"]) > version_tuple(expected_version) for u in updates):
        raise ValueError("Refusing to advertise an older version")
    return record["sha"], current


def commit_identity():
    # Prefer the actual GitHub Actions bot; never accidentally publish a
    # maintainer's personal email during manual recovery.
    if os.environ.get("GITHUB_ACTIONS") == "true":
        return {"name": "github-actions[bot]", "email": "41898282+github-actions[bot]@users.noreply.github.com"}
    name = subprocess.check_output(["git", "config", "user.name"], text=True).strip()
    email = subprocess.check_output(["git", "config", "user.email"], text=True).strip()
    if not name or not email.lower().endswith("@users.noreply.github.com"):
        raise ValueError("Set Git user.name and a GitHub no-reply user.email before publishing")
    return {"name": name, "email": email}


def publish(version, artifact, manifest):
    import base64
    repo = api(f"repos/{REPO}")
    if repo["private"] or repo["full_name"].lower() != REPO.lower() or repo["default_branch"] != BRANCH:
        raise ValueError("Update repository must be the expected public repository with a main branch")
    old_sha, current = current_update(version)
    identity = commit_identity()
    if current:
        for update in current["addons"].get(ADDON_ID, {}).get("updates", []):
            if update["version"] == version and update != manifest["addons"][ADDON_ID]["updates"][0]:
                raise ValueError("This version already advertises different bytes; increment the version")
    tag = f"v{version}"
    existing = api(f"repos/{REPO}/releases/tags/{tag}", allow_missing=True)
    if existing is None:
        # Manual workflow runs may create the version tag. Target the tested
        # commit, not a potentially newer main branch tip.
        target = os.environ.get("GITHUB_SHA") or subprocess.check_output(
            ["git", "rev-parse", "HEAD"], text=True).strip()
        if not re.fullmatch(r"[0-9a-f]{40}", target):
            raise ValueError("Missing exact tested Git commit")
        gh("release", "create", tag, str(artifact), "--repo", REPO, "--target", target,
           "--title", f"Bazaar {version}", "--notes", "Mozilla-signed unlisted Firefox add-on.")
    else:
        # Never overwrite an existing signed release. A rerun may publish the
        # manifest only if the existing release contains the exact tested XPI.
        if existing.get("draft"):
            raise ValueError("Release is a draft; finish the release or remove the incomplete draft before retrying")
        with tempfile.TemporaryDirectory() as tmp:
            gh("release", "download", tag, "--repo", REPO, "--pattern", artifact.name, "--dir", tmp)
            if (pathlib.Path(tmp) / artifact.name).read_bytes() != artifact.read_bytes():
                raise ValueError("Existing signed release differs; increment Bazaar's version")
    # Verify the public release exists and contains the expected asset before
    # changing the stable update document. Never publish a half-finished update.
    release = api(f"repos/{REPO}/releases/tags/{tag}")
    asset = next((a for a in release["assets"] if a["name"] == artifact.name), None)
    if release["draft"] or asset is None or asset["size"] != artifact.stat().st_size:
        raise ValueError("Public signed release asset missing or incomplete")
    expected_hash = manifest["addons"][ADDON_ID]["updates"][0]["update_hash"]
    if asset.get("digest") and asset["digest"] != expected_hash:
        raise ValueError("Published XPI digest differs from the signed file")
    if current == manifest:
        print(f"Bazaar {version} is already advertised.")
        return
    body = {"message": f"Advertise Bazaar {version}", "branch": BRANCH,
            "author": identity, "committer": identity,
            "content": base64.b64encode((json.dumps(manifest, indent=2) + "\n").encode()).decode()}
    if old_sha is not None:
        body["sha"] = old_sha
    gh("api", "--method", "PUT", f"repos/{REPO}/contents/updates.json",
       "--input", "-", body=body)
    print(f"Published Bazaar {version}. Firefox update URL: {UPDATE_URL}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--unsigned", type=pathlib.Path, required=True)
    parser.add_argument("--signed", type=pathlib.Path, required=True)
    parser.add_argument("--output", type=pathlib.Path, default=pathlib.Path("dist-firefox/publish"))
    parser.add_argument("--publish", action="store_true", help="Opt in to publishing via authenticated gh")
    args = parser.parse_args()
    version, artifact, manifest = prepare(args.unsigned, args.signed, args.output)
    (args.output / "updates.json").write_text(json.dumps(manifest, indent=2) + "\n")
    if args.publish:
        publish(version, artifact, manifest)
    else:
        print(f"Prepared update for {version} without publishing.")


if __name__ == "__main__":
    main()
