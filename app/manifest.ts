import type { MetadataRoute } from "next";

const icon = { src: "/apple-icon", sizes: "512x512", type: "image/png" };

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "io input/output",
    short_name: "io",
    description: "A simple input/output app",
    start_url: "/diary",
    display: "standalone",
    background_color: "#000",
    theme_color: "#ff0",
    icons: [icon],
    // On a long press of the app's icon, see DiaryAgendaDayNow
    shortcuts: [
      { name: "➕ Todo", url: "/diary?new=todo", icons: [icon] },
      { name: "➕ Workout", url: "/diary?new=workout", icons: [icon] },
    ],
    // Makes a todo of a link or text shared from another app, see the lists
    share_target: {
      action: "/lists",
      method: "GET",
      params: { title: "title", text: "text", url: "url" },
    },
  };
}
