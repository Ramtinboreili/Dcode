# Builds

Ready-made binaries, so a new machine can run Dcode without building it first.

| File | Platform | Built from | Reports version |
|---|---|---|---|
| `macos-arm64/dcode` | macOS, Apple Silicon | commit `0456097` on 2026-10-07 (0.3.1 plus the unreleased Phase 3 work) | 0.3.1 |
| `linux-amd64/` (`.deb`, `.rpm`, `.tar.gz`, `.vsix`) | Linux x86_64, any distribution with glibc 2.28 or newer (built on AlmaLinux 8 with `make packages`) | `Release 1.0.0` plus the web UI output fix and the hub build check (tag `v1.0.0`), 2026-12-02 | 1.0.0 |

SHA-256 of `macos-arm64/dcode`: `fb577199db5ab6e731de7f2fc893fb6f2dc10930c6726ac6d06ba239b835c4d8`

Install on an Apple Silicon Mac (no sudo needed):

```bash
install -m 0755 builds/macos-arm64/dcode /opt/homebrew/bin/dcode
dcode --version
```

It passed all 31 checks of `docs/dev/terminal_e2e.py --binary`.

## Linux (x86_64), 1.0.0

SHA-256:

```
38c6327f1dca665a06324fb1589e2189b785002173d264506070e04bd26b6788  dcode-1.0.0-1.x86_64.rpm
def82c47db5e25de8ff5bef61c0ce2253171d11cb4255c9c173c202ac3a2b08c  dcode_1.0.0_amd64.deb
36d5f33f24e279471932458051768de5596a30545546a4832d2ae0538484c9be  dcode-1.0.0-linux-x86_64.tar.gz
fdea174f40681dcf726dd1535cbf21c7a738c114feac507e1331fd4b4a9116ca  dcode-1.0.0.vsix
```

```bash
sudo packaging/install-airgap.sh builds/linux-amd64/dcode_1.0.0_amd64.deb       # Debian / Ubuntu
sudo packaging/install-airgap.sh builds/linux-amd64/dcode-1.0.0-1.x86_64.rpm    # RHEL / Rocky / Alma / Fedora / SUSE
tar -xzf builds/linux-amd64/dcode-1.0.0-linux-x86_64.tar.gz && ./dcode-1.0.0-linux-x86_64/install.sh   # any Linux, no root
code --install-extension builds/linux-amd64/dcode-1.0.0.vsix                    # the VS Code extension (any OS)
dcode --version
```

- All three packages hold the same binary. Python and every dependency are inside, including the PostgreSQL and MySQL drivers.
- It was built on glibc 2.28, so it runs on RHEL 8+, Debian 10+ and Ubuntu 20.04+. The 1.0.0 `.rpm` and tarball were installed and run in an AlmaLinux 8 container; the `.deb` was unpacked and its binary run on Ubuntu 24.04 (no Debian container this time; 0.8.0's ran in Debian 12).
- The binary passed all 101 checks of `docs/dev/terminal_e2e.py --binary`.
- The VS Code extension (`.vsix`) is plain JavaScript with no dependencies: install it with `code --install-extension`, or Extensions → … → Install from VSIX.
- The Docker image is not stored here (84 MB): `make docker` builds `dist/dcode-1.0.0-docker-x86_64.tar.gz`.
- The 0.4.0 `.deb` was removed: it needed glibc 2.35 and Debian 11 could not open it.
- The macOS binary above is still 0.3.1; rebuild it on a Mac. There is no arm64 Linux build.

To rebuild: `make mac PYTHON=.venv/bin/python`, then copy `dist/dcode` here.
