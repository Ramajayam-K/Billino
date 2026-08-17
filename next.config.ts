import type {
  NextConfig,
} from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Brand logos and Product images are limited by application
      // validation to 2 MB. Allow multipart/FormData overhead while
      // keeping a bounded Server Action request size.
      bodySizeLimit: "5mb",
    },
  },
};

export default nextConfig;
