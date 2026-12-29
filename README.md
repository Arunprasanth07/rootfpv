# RootFPV · Drone racing and gear

A local FPV racing simulator, interactive quad builder and fictional drone store. The browser talks to Nginx, which serves the frontend and forwards API calls to Node and SQLite.

![RootFPV racing quad on a floodlit course](web/race.png)

## Explore RootFPV

- **Racing** offers two fictional 12-gate time trials named for Dubai and Chennai. Steer with WASD, arrow keys or a mouse or touchscreen drag. Press P to pause. The arcade game handles forward flight and keeps a personal best for each course in this browser.
- **Drone Lab** connects six interactive markers to explanations and related parts.
- **Workbench** lets you assemble a virtual quad in nine steps or start with a preset. Drag the model to rotate it, select a part to swap it, or use Exploded view to inspect the stack. Three builds are saved in this browser. Open Parts list to export a CSV or add the parts to your cart.
- **Flight check** unlocks a time trial for a finished build. Raise the virtual throttle above 25%, then return it to zero. Parts affect handling and speed. Each configuration has its own race records. The compatibility rules, weights and performance estimates are fictional and apply only to this simulation.
- **Timeline** covers six milestones from 1935 to 2023 with a source for each entry. Select Future to explore three possible designs and see how speed and video latency affect the distance a drone travels before the pilot sees an image.

[Release and Docker Hub guide](RELEASE.md) · [CI tests](.github/workflows/shop.yml)

## Open the shop

Install [Docker Desktop](https://docs.docker.com/desktop/) with Linux containers or [Docker Engine](https://docs.docker.com/engine/install/) with the Compose plugin. Start Docker. Open a terminal in this project's root, where you see `api`, `web` and `docker`. No cloud account, API key or package installation is needed.

```sh
cd docker
docker compose up --build -d --wait
docker compose ps
```

Look for **healthy** beside both services. Open **[RootFPV on port 8787](http://127.0.0.1:8787)**. The first build needs internet access to download base images. If the port is busy, copy the sample environment file in this folder to .env, change SHOP_PORT and run Compose up again.

**First challenge** — Add two Vector 5 quads and one Tri-Blade Props set under FPV Parts. With standard delivery the total should be **$910**. Place the order using the sample details, open the JSON receipt and bookmark its address. Run the following in the same terminal and reload the receipt.

```sh
docker compose down
docker compose up -d --wait
```

Your receipt should still open. Run `docker compose down` when finished. Adding `-v` would delete the order volume.

## Inside a request

```mermaid
flowchart LR
    Browser["Browser · 127.0.0.1:8787"] --> Web["Nginx · web:8080"]
    Web -->|HTML, CSS, JS, images| Files["Static files"]
    Web -->|/api/| API["Node · api:8080"]
    API --> Products["products.json"]
    API --> DB[("SQLite · orders volume")]
```

| Explore | What lives there |
| --- | --- |
| [web/](web/) | Browse 41 products, search, filter, save favorites and check out. The browser saves your cart, wishlist and order links locally. Use My orders to reopen or print a receipt and buy again. |
| [api/](api/) | The server validates quantities, calculates USD prices and delivery fees, and stores orders in SQLite. Repeat submissions with the same request key and items return the original order if the delivery selection also matches. |
| [docker/](docker/) | Two Dockerfiles, Nginx configuration, Compose, a development override and a sample port setting. The build context starts one level above this folder. |
| [tests/](tests/) | API, racing and Workbench tests, plus a smoke test that places one demo order through the shop. |
| [GitHub Actions](.github/workflows/shop.yml) | Validates Compose, builds both images and checks the running shop on pushes and pull requests. No publishing credentials needed. |

## Work on the code without Docker

From the repository root, use Node.js 24. Stop Compose first if it uses the same port.

```sh
node --test tests/shop.test.mjs tests/racing.test.mjs tests/workbench.test.mjs
node api/server.mjs
```

Open the same local URL. In a second terminal at the repository root, run `node tests/smoke.mjs`. Stop Node with Ctrl+C. This preview serves files directly and writes to `data/shop.db`. Compose keeps a separate database in its volume.

## Scope and credits

The Workbench uses the bundled [Three.js 0.160.1](web/vendor/three/LICENSE) module for 3D geometry and rendering. A canvas renderer handles browsers without WebGL 2.

This local demo uses fictional products and sample contact details. Choose standard or express delivery to the UAE or India, or pickup in Deira, Dubai or Chennai, India. Contact details stay in memory until you reload. Anyone with a receipt link and access to the app can view the items, total, delivery method and country. Keep it local. It has no authentication, stock reservation, payment processing or real fulfillment.

The banners and product sheets are AI-generated illustrations. The companion repository rootfpv-docker-course contains the guided lessons and pins a compatible version of this project.
