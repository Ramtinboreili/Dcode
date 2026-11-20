# Builds

Ready-made binaries, so a new machine can run Dcode without building it first.

| File | Platform | Built from | Reports version |
|---|---|---|---|
| `macos-arm64/dcode` | macOS, Apple Silicon | commit `0456097` on 2026-10-07 (0.3.1 plus the unreleased Phase 3 work) | 0.3.1 |
| `linux-amd64/` (`.deb`, `.rpm`, `.tar.gz`, `.vsix`) | Linux x86_64, any distribution with glibc 2.28 or newer (built on AlmaLinux 8 with `make packages`) | `Release 1.0.0` plus the web UI output fix (tag `v1.0.0`), 2026-11-20 | 1.0.0 |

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
1be573f02c46d4daf0499f1c18b4a0a5b6c351d885263459c8ab89f98e9c1199  dcode-1.0.0-1.x86_64.rpm
ea9380b4655aaf55638a569c1b5b13547102e4d6b0a1e7bd3b44ddaa40c2a07d  dcode_1.0.0_amd64.deb
1085732cec518f190136867187ef4a120d9a7622ca2e4422d9c5580b6724ff4c  dcode-1.0.0-linux-x86_64.tar.gz
60f170effdaa4368fbc4cdd0e9434ebacf392f7900eb95b02609931098faa2d6  dcode-1.0.0.vsix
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
