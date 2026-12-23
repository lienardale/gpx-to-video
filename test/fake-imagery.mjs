// Loaded before the server in the Docker smoke test: answers the Mapillary
// calls, so the test needs no token and no network.
import sharp from "sharp";

const realFetch = globalThis.fetch;
let n = 0;

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname === "graph.mapillary.com") {
    const lat = Number(url.searchParams.get("lat"));
    const lng = Number(url.searchParams.get("lng"));
    n++;
    return Response.json({
      data: [
        {
          id: `fake-${n}`,
          geometry: { type: "Point", coordinates: [lng, lat] },
          thumb_2048_url: `https://fake.test/${n}.jpg`,
          // Every other image is a panorama, which takes the cropping path.
          is_pano: n % 2 === 0,
          compass_angle: (n * 90) % 360,
        },
      ],
    });
  }
  if (url.hostname === "fake.test") {
    const i = Number.parseInt(url.pathname.slice(1), 10);
    const jpeg = await sharp({
      create: { width: 1024, height: 512, channels: 3, background: { r: (i * 40) % 256, g: 120, b: 180 } },
    })
      .jpeg()
      .toBuffer();
    return new Response(jpeg);
  }
  return realFetch(input, init);
};
