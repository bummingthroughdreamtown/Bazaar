import json, pathlib, subprocess, tempfile, zipfile, sys
archive = pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'dist-firefox/Bazaar-firefox.zip')
with zipfile.ZipFile(archive) as package:
    assert package.testzip() is None
    files = set(package.namelist())
    assert 'manifest.json' in files, 'Manifest must be at ZIP root'
    manifest = json.loads(package.read('manifest.json'))
    assert manifest['manifest_version'] == 3
    assert manifest['name'] == 'Bazaar for Firefox'
    assert manifest['browser_specific_settings']['gecko_android']['strict_min_version'] == '140.0'
    assert manifest['browser_specific_settings']['gecko']['id'] == '{12eb1a83-55e9-45af-a13c-1f879e6b951c}'
    assert manifest['browser_specific_settings']['gecko']['update_url'] == 'https://raw.githubusercontent.com/bummingthroughdreamtown/Bazaar/main/updates.json'
    for host in ('https://www.facebook.com/*','https://m.facebook.com/*'):
        assert host in manifest['host_permissions']
        assert all(host in entry['matches'] for entry in manifest['content_scripts'])
    css = package.read('overlay.css').decode()
    assert '.mkp-ext-panel.mkp-ext-compact .mkp-ext-panel-body' in css
    assert 'env(safe-area-inset-bottom,0px)' in css
    assert b'@media (pointer: coarse)' in package.read('popup.html')

    assert {'webRequest', 'webRequestBlocking'} <= set(manifest['permissions'])
    assert 'tabHide' in manifest['optional_permissions'] and 'tabHide' not in manifest['permissions']
    assert b'id="enable-hidden-loader"' in package.read('popup.html')
    assert 'https://*.fbcdn.net/*' in manifest['host_permissions']
    assert 'https://*.basemaps.cartocdn.com/*' in manifest['host_permissions']
    assert not any('tile.openstreetmap.org' in host for host in manifest['host_permissions'])
    assert all(b'tile.openstreetmap.org' not in package.read(name) for name in files if name.endswith(('.js', '.html')))
    assert b'type="password"' in package.read('popup.html')
    expected = set(manifest['background']['scripts']) | set(manifest['icons'].values())
    expected.add(manifest['action']['default_popup'])
    for script in manifest['content_scripts']:
        expected.update(script['js'])
        expected.update(script['css'])
    assert expected <= files
    content = package.read('content.js').decode()
    assert 'APP_URL' not in content and 'mkp_import' not in content
    assert 'MKP_SHOW_MAP' in content and 'findFacebookMenu' in content
    assert 'Visual Map Search' in content and 'Visual Map Search' in package.read('popup.html').decode()
    assert 'www.messenger.com/marketplace' not in content and 'www.messenger.com/marketplace' not in package.read('popup.html').decode()
    assert 'home-feed.js' in expected and 'home-feed.css' in expected
    assert '.bazaar-home-feed-hidden { display:none !important; }' in package.read('home-feed.css').decode()
    for toggle in ('hide-home-reels', 'hide-home-people', 'hide-home-ads'):
        assert ('id="' + toggle + '"').encode() in package.read('popup.html')
    assert 'findMeetupChoiceNode' not in content and 'injectInlineDriveBadge' not in content
    assert 'syncShippingFilter' in content and 'renderToolbarDrive' in content
    assert 'Does not meet current tag filter criteria' in content
    assert 'MKP_IMAGE_FILTER_STATE' in content
    assert 'MKP_RANK_CITY_DISTANCE' in content and 'loadMoreRankResults' in content
    assert 'MKP_LOAD_MORE_STEP' in content and 'runLoaderWorker' in content
    assert 'MKP_LOADER_ROLE' in package.read('background.js').decode()
    assert 'MKP_RANK_FEED_LOAD' in content and 'MKP_RANK_CACHE_READ' in content
    assert 'MKP_SEARCH_CACHE_SAVE' in content and 'MKP_SEARCH_CACHE_LOAD' in content
    assert 'MKP_SAVED_INDEX_UPDATE' in content and 'mkp-ext-saved-outline' in package.read('overlay.css').decode()
    assert 'Freshly Loaded' in content and 'mkp-ext-ranked-fresh' in package.read('overlay.css').decode()
    assert '.mkp-ext-ranked-fresh-label { position:absolute;bottom:8px;right:8px;' in css
    assert '.mkp-ext-ranked-hide { position:absolute;top:8px;right:8px;' in css
    assert '.mkp-ext-filter-image { background:#000000' in css
    assert '.mkp-ext-saved-mileage' in css and 'MKP_NATIVE_HIDE_EVICT' in content and 'MKP_SHIP_ONLY_UPDATE' in content and 'MKP_RANK_HIDE' not in content
    assert 'mkp-ext-ranked-results' in package.read('overlay.css').decode()
    assert 'mkp-ext-shipping-grid' in package.read('overlay.css').decode()
    with tempfile.TemporaryDirectory() as directory:
        for name in files:
            if name.endswith('.js'):
                path = pathlib.Path(directory) / name
                path.write_bytes(package.read(name))
                subprocess.run(['node', '--check', str(path)], check=True)
        subprocess.run(['node', 'scripts/test-carto.mjs', directory], check=True)
        subprocess.run(['node', 'scripts/test-saved-nav.mjs', directory], check=True)
        subprocess.run(['node', 'scripts/test-home-feed.mjs', directory], check=True)
        subprocess.run(['node', 'scripts/test-search-cache.mjs', directory], check=True)
        subprocess.run(['node', 'scripts/test-loader.mjs', directory], check=True)
        subprocess.run(['node', 'scripts/test-visual-map.mjs', directory], check=True)
subprocess.run([sys.executable, 'scripts/test-firefox-update.py', str(archive)], check=True)
print('ZIP integrity, manifest references, standalone map wiring, CARTO configuration and JS syntax OK.')
