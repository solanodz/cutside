import type { NextConfig } from "next";

const config: NextConfig = {
  redirects: () =>
    Promise.resolve([
      // The page of example films is gone; its links are still around.
      { source: "/examples", destination: "/#pieces", permanent: false },
      // So are the films; published packages still link to them.
      { source: "/films/:film*", destination: "/", permanent: false },
      // The site's address in published packages.
      {
        source: "/:path*",
        has: [{ type: "host", value: "mgv-films.vercel.app" }],
        destination: "https://cutside-films.vercel.app/:path*",
        permanent: true,
      },
    ]),
};

export default config;
