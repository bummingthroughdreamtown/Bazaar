"""Offline checks; synthetic signature metadata is not a valid Mozilla signature."""
import base64
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
from unittest.mock import patch
import zipfile

spec = importlib.util.spec_from_file_location("publisher", Path(__file__).with_name("publish-firefox-update.py"))
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)
unsigned = Path(sys.argv[1])


def expect_error(fn, substring):
    try:
        fn()
    except ValueError as e:
        assert substring in str(e), e
    else:
        raise AssertionError("Expected publishing guard to reject input")


with tempfile.TemporaryDirectory() as tmp_str:
    tmp = Path(tmp_str)
    fake = tmp / "SYNTHETIC-TEST-ONLY.xpi"
    with zipfile.ZipFile(unsigned) as source, zipfile.ZipFile(fake, "w") as dest:
        for name in source.namelist():
            dest.writestr(name, source.read(name))
        dest.writestr("META-INF/mozilla.rsa", b"offline fixture, not signed")
        dest.writestr("META-INF/mozilla.sf", b"offline fixture, not signed")
    version, artifact, manifest = publisher.prepare(unsigned, fake, tmp / "prepared")
    update = manifest["addons"][publisher.ADDON_ID]["updates"][0]
    assert update["version"] == version
    assert update["update_link"].endswith(f"/v{version}/Bazaar-firefox-v{version}.xpi")
    assert update["update_hash"] == "sha256:" + hashlib.sha256(fake.read_bytes()).hexdigest()
    expect_error(lambda: publisher.prepare(unsigned, unsigned, tmp / "reject"), "signature files missing")
    mismatch = tmp / "wrong.xpi"
    with zipfile.ZipFile(fake) as source, zipfile.ZipFile(mismatch, "w") as dest:
        for name in source.namelist():
            dest.writestr(name, source.read(name) + (b"\n// changed" if name == "content.js" else b""))
    expect_error(lambda: publisher.prepare(unsigned, mismatch, tmp / "reject"), "does not match")
    # Mock only the GitHub API/CLI boundary: version checks, asset-first ordering,
    # and immutable release protection run using the real publishing functions.
    release_path = f"repos/{publisher.REPO}/releases/tags/v{version}"
    latest_path = f"repos/{publisher.REPO}/contents/updates.json?ref=main"
    uploads = []
    remote = {"release": None, "manifest": None, "private": False}

    def api(path, allow_missing=False):
        if path == f"repos/{publisher.REPO}":
            return {"private": remote["private"], "full_name": publisher.REPO, "default_branch": "main"}
        if path == latest_path:
            if remote["manifest"] is None:
                assert allow_missing
                return None
            return {"sha": "test-sha", "content": base64.b64encode(json.dumps(remote["manifest"]).encode()).decode()}
        if path == release_path:
            return remote["release"]
        raise AssertionError(path)

    def gh(*args, body=None, **kwargs):
        if args[:2] == ("release", "create"):
            assert remote["release"] is None
            uploads.append("release")
            remote["release"] = {"draft": False, "assets": [{
                "name": artifact.name, "size": artifact.stat().st_size, "digest": update["update_hash"]}]}
        elif args[:2] == ("release", "download"):
            (Path(args[args.index("--dir")+1]) / artifact.name).write_bytes(artifact.read_bytes())
            uploads.append("verify-existing")
        elif args[:3] == ("api", "--method", "PUT"):
            assert remote["release"] and not remote["release"]["draft"]
            assert body["author"]["email"].endswith("@users.noreply.github.com") and body["author"] == body["committer"]
            uploads.append("advertise")
            remote["manifest"] = json.loads(base64.b64decode(body["content"]))
        else:
            raise AssertionError(args)

    with patch.object(publisher, "api", api), patch.object(publisher, "gh", gh), patch.dict("os.environ", {"GITHUB_ACTIONS": "true", "GITHUB_SHA": "a"*40}):
        publisher.publish(version, artifact, manifest)
        assert uploads == ["release", "advertise"]
        assert remote["manifest"] == manifest
        publisher.publish(version, artifact, manifest)
        assert uploads == ["release", "advertise", "verify-existing"]
        remote["manifest"] = {"addons": {publisher.ADDON_ID: {"updates": [{"version": "999.0.0"}]}}}
        expect_error(lambda: publisher.publish(version, artifact, manifest), "older version")
        remote["private"] = True
        expect_error(lambda: publisher.publish(version, artifact, manifest), "public repository")
        assert uploads == ["release", "advertise", "verify-existing"]
print("Offline auto-update tests: stable ID, signed artifact matching, hash, version ordering, public-host guard, publish-before-advertise, safe rerun passed.")
