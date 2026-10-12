import { useEffect, useRef } from "react";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { useDocumentTitle, useRoute } from "./lib/hooks";
import { HowItWorks } from "./pages/HowItWorks";
import { Landing } from "./pages/Landing";
import { MyOrders } from "./pages/MyOrders";
import { NewOrder } from "./pages/NewOrder";
import { NotFound } from "./pages/NotFound";
import { OrderPage } from "./pages/OrderPage";

export function App() {
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);
  const routeKey = route.name === "order" ? `order:${route.id}` : route.name;

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [routeKey]);

  const titles: Record<string, string> = {
    landing: "Ebb, sell size without moving the market",
    new: "New order · Ebb",
    orders: "My orders · Ebb",
    how: "How it works · Ebb",
    notfound: "Not found · Ebb",
  };
  useDocumentTitle(route.name === "order" ? `Order #${route.id} · Ebb` : titles[route.name]);

  let page;
  switch (route.name) {
    case "new":
      page = <NewOrder />;
      break;
    case "orders":
      page = <MyOrders />;
      break;
    case "order":
      page = <OrderPage key={route.id} idText={route.id} />;
      break;
    case "how":
      page = <HowItWorks />;
      break;
    case "notfound":
      page = <NotFound />;
      break;
    default:
      page = <Landing />;
  }

  return (
    <>
      <button type="button" className="skip-link" onClick={() => mainRef.current?.focus()}>
        Skip to content
      </button>
      <Header />
      <main id="main" ref={mainRef} tabIndex={-1} style={{ outline: "none" }}>
        {page}
      </main>
      <Footer />
    </>
  );
}
