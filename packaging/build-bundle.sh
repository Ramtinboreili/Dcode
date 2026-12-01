#!/usr/bin/env bash
#
# One tar with everything a machine with no network needs: the packages, the installer, the VS Code
# extension, the Docker image, the user guide and checksums. Run after `make packages`.
#
# Output: dist/dcode-<version>-bundle-linux-<arch>.tar
#
# The packages inside are already compressed, so the bundle is a plain tar. The Docker image and the
# extension sit in folders of their own: install-airgap.sh picks the first dcode-*.tar.gz next to it
# on a machine without dpkg or rpm, and that must be the Linux tarball, not the image.
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON="${PYTHON:-python3}"
VERSION="$(cd "${ROOT_DIR}" && "${PYTHON}" -c 'import dcode; print(dcode.__version__)')"
ARCH="$(uname -m)"
DEB_ARCH="$([[ "${ARCH}" == "x86_64" ]] && echo amd64 || echo "${ARCH}")"
DIST="${ROOT_DIR}/dist"
NAME="dcode-${VERSION}-bundle-linux-${ARCH}"

need=("dcode_${VERSION}_${DEB_ARCH}.deb" "dcode-${VERSION}-1.${ARCH}.rpm" "dcode-${VERSION}-linux-${ARCH}.tar.gz"
      "dcode-${VERSION}.vsix" "dcode-${VERSION}-docker-${ARCH}.tar.gz")
for file in "${need[@]}"; do
  [[ -f "${DIST}/${file}" ]] || { echo "ERROR: dist/${file} is missing: run 'make packages' first." >&2; exit 1; }
done

STAGE="$(mktemp -d)"
trap 'rm -rf "${STAGE}"' EXIT
OUT="${STAGE}/${NAME}"
mkdir -p "${OUT}/vscode" "${OUT}/docker"
cp "${DIST}/${need[0]}" "${DIST}/${need[1]}" "${DIST}/${need[2]}" "${OUT}/"
cp "${DIST}/${need[3]}" "${OUT}/vscode/"
cp "${DIST}/${need[4]}" "${OUT}/docker/"
install -m 0755 "${ROOT_DIR}/packaging/install-airgap.sh" "${OUT}/install-airgap.sh"
cp "${ROOT_DIR}/dcode/web/guide.html" "${OUT}/guide.html"
cp "${ROOT_DIR}/CHANGELOG.md" "${OUT}/CHANGELOG.md"

cat > "${OUT}/README.txt" <<EOF
Dcode ${VERSION} for Linux ${ARCH}: everything for a machine with no network.

Install (pick one; each holds the same binary, built on glibc 2.28: RHEL 8+, Debian 10+, Ubuntu 20.04+):

  sudo ./install-airgap.sh                                  # finds the .deb or .rpm that fits this machine
  sudo ./install-airgap.sh dcode_${VERSION}_${DEB_ARCH}.deb           # Debian / Ubuntu
  sudo ./install-airgap.sh dcode-${VERSION}-1.${ARCH}.rpm         # RHEL / Rocky / Alma / Fedora / SUSE
  tar -xzf dcode-${VERSION}-linux-${ARCH}.tar.gz && ./dcode-${VERSION}-linux-${ARCH}/install.sh   # no root needed
  dcode --version

VS Code extension (any OS):   code --install-extension vscode/dcode-${VERSION}.vsix
Container image:              docker load -i docker/dcode-${VERSION}-docker-${ARCH}.tar.gz   (run it with --network host)
User guide (English / Persian, works offline): guide.html, also served by Dcode at /guide.
What's new: CHANGELOG.md

Check the files first:        sha256sum -c SHA256SUMS
EOF

(cd "${OUT}" && find . -type f ! -name SHA256SUMS | sed 's|^\./||' | sort | xargs sha256sum > SHA256SUMS)
# Owner and dates of the files don't matter on the other machine: keep them neutral.
tar --owner=0 --group=0 --numeric-owner -C "${STAGE}" -cf "${DIST}/${NAME}.tar" "${NAME}"
(cd "${DIST}" && sha256sum "${NAME}.tar" > "${NAME}.tar.sha256")
echo ">> ${DIST}/${NAME}.tar"
ls -lh "${DIST}/${NAME}.tar" | awk '{print "   " $5}'
