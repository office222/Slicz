import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import App from "@/App";

// Host catch-all: hands every Saveers path to the imported react-router app.
export const Route = createFileRoute("/$")({
  head: () => ({ meta: [{ title: "Shop SLICZ" }, { name: "description", content: "Browse SLICZ creator marketplace products, stores and seller tools." }, { property: "og:title", content: "Shop SLICZ" }, { property: "og:description", content: "Original products and creator stores on SLICZ." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: CatchAllRoute,
});

function CatchAllRoute() {
  return (
    <ClientOnly>
      <App />
    </ClientOnly>
  );
}
