# PWA identity isolation

The installed identity of this app is https://boredpolymath.github.io/DebtShark/.

The manifest explicitly sets the id, launch URL, and scope to `/DebtShark/`. Under the Web App Manifest specification, a relative id of `./` resolves to the hostname root and can replace another installed project with that same id.

The deployment guard checks repository ownership, manifest identity, launch URL, scope, title, icon paths, and cache ownership before upload. On GitHub Pages, the worker activates only at `/DebtShark/`. A misplaced copy retires its own registration. The active worker handles DebtShark’s launch URLs and listed app files. It reads and removes only caches from its own namespace and scope.

On first load, the app moves its eight historical `bps-` record keys into the `debtshark:` namespace. Each old value is removed only after a copy is present under the new key. The migration leaves other storage keys and newer records in place.

## Repair an installation affected by the old shared identity

Open each app's explicit browser URL and export its saved records using its backup feature before changing installed shortcuts. Check that each backup opens correctly in the corresponding app.

After the corrected manifests are live, install each app separately from its own URL. The browser may keep an existing shortcut attached to the old hostname-root identity. Remove that obsolete shortcut after the new installations work. Keep browser site data when removing it. Avoid any option to delete site data or clear browsing data, since the apps share the same hostname and records could be affected.

The app cannot safely rename an already installed conflicting identity through a manifest change. Existing installed shortcuts may therefore require this one-time repair.

## Shared origin

GitHub Pages projects under boredpolymath.github.io share an origin. Distinct manifest IDs, worker scopes, and storage namespaces prevent accidental app replacement and interference. The browser still grants same-origin code access to shared storage.

[Web App Manifest identity specification](https://www.w3.org/TR/appmanifest/#id-member)
