import type { NextConfig } from "next";

const config: NextConfig = {
  redirects: () =>
    Promise.resolve([
      // The page of example films is gone; its links are still around.
      { source: "/examples", destination: "/#pieces", permanent: false },
      // Links in published packages and other sites still use these addresses.
      { source: "/films/mgv.mp4", destination: "/films/cutside.mp4", permanent: true },
      {
        source: "/:path*",
        has: [{ type: "host", value: "mgv-films.vercel.app" }],
        destination: "https://cutside-films.vercel.app/:path*",
        permanent: true,
      },
    ]),
};

export default config;
