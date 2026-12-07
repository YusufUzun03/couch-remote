# Code signing policy

Free code signing for the Windows build is provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org). (Applies once the application is approved; until then the release files are unsigned.)

## What is signed
- `CouchRemote.exe` (Windows), built from this repository's tagged source by the GitHub Actions workflow [`release.yml`](.github/workflows/release.yml). Nothing is built on a developer machine for release.
- Every release file also carries a signed build attestation: `gh attestation verify <file> --repo YusufUzun03/couch-remote`.

## Roles
- Author, reviewer and release approver: [Yusuf Uzun](https://github.com/YusufUzun03) (sole maintainer). All maintainers use multi-factor authentication on GitHub and SignPath.

## Privacy
CouchRemote has no developer server and collects no data. The only network contact by the PC program, apart from the local network to the user's own phone, is an optional update check to `api.github.com` (once a day; disable with the environment variable `COUCH_NO_UPDATE_CHECK`). Details: [privacy policy](https://yusufuzun03.github.io/couch-remote/privacy.html).

## Reporting
Report a problem with a signed file through a GitHub issue or the repository's security advisory form. See [SECURITY.md](SECURITY.md).
