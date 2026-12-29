# Release RootFPV to Docker Hub

The shop uses two images. **rootfpv-web** contains Nginx, the frontend and its assets. **rootfpv-api** contains Node and the catalog. The database belongs in the runtime volume. Both services use an identical release version.

## Configure the website repository once

1. Create **rootfpv-api** and **rootfpv-web** in the intended Docker Hub namespace. Set visibility on each before the first push. A public shop image exposes its packaged code and assets.
2. Create a [Docker Hub access token](https://docs.docker.com/security/access-tokens/) that can read and write the two repositories. No delete permission is needed. If available, scope it to just these repositories. Choose an expiry and record it privately.
3. In the GitHub **rootfpv** repository go to **Settings → Secrets and variables → Actions**. Under **Variables**, create `DOCKERHUB_USERNAME` with the Docker ID used to log in. For an organization destination, also set `DOCKERHUB_NAMESPACE` to the organization slug. Under **Secrets**, create `DOCKERHUB_TOKEN` with the token. Keep it out of chat, source files, Git and command history.
4. Enable GitHub Actions. Normal pushes and pull requests run checks only. The course repository needs no Docker Hub credentials.

## Publish an unused version

Open **Actions → Publish RootFPV images → Run workflow**, choose **main** and enter an unused three-part version such as `1.0.0`. Run only after reviewing the workflow, commit and destination. This sends two image indexes and their platform images to Docker Hub. No floating latest tag is assigned.

The [release workflow](.github/workflows/publish.yml) runs the [application checks](.github/workflows/shop.yml), checks for existing tags and builds for Linux AMD64 and ARM64. It verifies that both indexes contain both platforms. A Linux AMD64 runner pulls the pair and places a demo order against a temporary database. Review the job summary for the source revision and two digests. Test on native ARM64 before relying on that target.

The two pushes are separate operations. If either upload or verification fails, check the registry for a partial release. Use a new version for a retry and leave the previous known-good pair in use. For stronger protection, enable immutable version tags in Docker Hub where supported.

## Run an existing release

Download [the standalone Compose file](docker/compose.hub.yaml) or use it from this repository. For private repositories, sign in interactively with `docker login` using an account with pull access. Replace YOUR_NAMESPACE and select the published version.

```powershell
# PowerShell from the website repository root
$env:DOCKERHUB_NAMESPACE = 'YOUR_NAMESPACE'
$env:RELEASE = '1.0.0'
docker compose -f docker/compose.hub.yaml config --images
docker compose -f docker/compose.hub.yaml pull
docker compose -f docker/compose.hub.yaml up -d --wait
```

For Bash set `export DOCKERHUB_NAMESPACE=YOUR_NAMESPACE` and `export RELEASE=1.0.0` before the same Compose commands. Open [the demo](http://127.0.0.1:8794/) and [health check](http://127.0.0.1:8794/api/health). This project uses its own volume. Stop with `docker compose -f docker/compose.hub.yaml down` to keep orders. Back up the database and review schema compatibility before going back to an older release.

The release distributes containers. It does not deploy an internet-facing store. Keep the unauthenticated demo bound to loopback and use sample data only.
