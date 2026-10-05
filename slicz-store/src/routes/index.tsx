import { createFileRoute, ClientOnly } from "@tanstack/react-router";
import App from "@/App";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [{ title: "SLICZ — Very Slick Designs." }, { name: "description", content: "Shop original clothing, personalized gifts, handmade goods and creative products from independent sellers." }, { property: "og:title", content: "SLICZ — Very Slick Designs." }, { property: "og:description", content: "Looking is free. Looking slick at SLICZ is easy." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: HomeRoute,
});

function HomeRoute() {
  return (
    <ClientOnly>
      <App />
    </ClientOnly>
  );
}
