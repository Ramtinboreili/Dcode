# Builds

Ready-made binaries, so a new machine can run Dcode without building it first.

| File | Platform | Built from | Reports version |
|---|---|---|---|
| `macos-arm64/dcode` | macOS, Apple Silicon | commit `0456097` on 2026-10-07 (0.3.1 plus the unreleased Phase 3 work) | 0.3.1 |

SHA-256 of `macos-arm64/dcode`: `fb577199db5ab6e731de7f2fc893fb6f2dc10930c6726ac6d06ba239b835c4d8`

Install on an Apple Silicon Mac (no sudo needed):

```bash
install -m 0755 builds/macos-arm64/dcode /opt/homebrew/bin/dcode
dcode --version
```

It passed all 31 checks of `docs/dev/terminal_e2e.py --binary`.

## Linux (x86_64), 1.0.1

The Linux packages are not kept in git (each release is ~80 MB of binaries). Build them from tag `v1.0.1` with `make packages` and `make bundle`; they land in `dist/`, and `dist/dcode-1.0.1-bundle-linux-x86_64.tar` holds all of them with an installer, the guide and `SHA256SUMS`.

SHA-256 of the 1.0.1 build (2026-12-02):

```
cd120c5cde4ecb4cc5d35da4dfa43c79d7b8db7441307a4bacb08bfb624ce618  dcode-1.0.1-1.x86_64.rpm
92bbfc481d8c0515e5ac6b3c8fd47bd2581bdf74e93a2faa3a2a68ba007c570c  dcode_1.0.1_amd64.deb
11495889e3884dece5176a6a30a89de2789307258f6ac45db2c551a9fc1e41fd  dcode-1.0.1-linux-x86_64.tar.gz
cff9a6cc084b8f1c24743d325a1ce3924312efdff98e9bb454f33f83121835a3  dcode-1.0.1.vsix
```

```bash
sudo packaging/install-airgap.sh dist/dcode_1.0.1_amd64.deb       # Debian / Ubuntu
sudo packaging/install-airgap.sh dist/dcode-1.0.1-1.x86_64.rpm    # RHEL / Rocky / Alma / Fedora / SUSE
tar -xzf dist/dcode-1.0.1-linux-x86_64.tar.gz && ./dcode-1.0.1-linux-x86_64/install.sh   # any Linux, no root
code --install-extension dist/dcode-1.0.1.vsix                    # the VS Code extension (any OS)
dcode --version
```

- All three packages hold the same binary. Python and every dependency are inside, including the PostgreSQL and MySQL drivers.
- It was built on glibc 2.28, so it runs on RHEL 8+, Debian 10+ and Ubuntu 20.04+. The 1.0.1 `.deb` was installed and run on Ubuntu 24.04; the `.rpm` and tarball hold the same binary, built on AlmaLinux 8 (1.0.0's ran in an AlmaLinux 8 container, 0.8.0's `.deb` in Debian 12).
- The binary passed all 101 checks of `docs/dev/terminal_e2e.py --binary`.
- The VS Code extension (`.vsix`) is plain JavaScript with no dependencies: install it with `code --install-extension`, or Extensions → … → Install from VSIX.
- `make packages` also builds the Docker image, `dist/dcode-1.0.1-docker-x86_64.tar.gz`.
- The 0.4.0 `.deb` was removed: it needed glibc 2.35 and Debian 11 could not open it.
- The macOS binary above is still 0.3.1; rebuild it on a Mac. There is no arm64 Linux build.

To rebuild: `make mac PYTHON=.venv/bin/python`, then copy `dist/dcode` here.
