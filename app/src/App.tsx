import { Header } from "./components/Header";
import { AddressLink } from "./components/ExplorerLink";
import { KURU_BOOK, VAULT_ADDRESS } from "./lib/chain";
import { useRoute } from "./lib/hooks";
import { Landing } from "./pages/Landing";
import { MyOrders } from "./pages/MyOrders";
import { NewOrder } from "./pages/NewOrder";
import { OrderPage } from "./pages/OrderPage";

export function App() {
  const route = useRoute();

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
    default:
      page = <Landing />;
  }

  return (
    <>
      <Header />
      <main id="main">{page}</main>
      <footer className="site-footer">
        <div className="container footer-row small muted">
          <span>Ebb on Monad mainnet</span>
          <span>
            Vault <AddressLink address={VAULT_ADDRESS} /> Kuru <AddressLink address={KURU_BOOK} />
          </span>
        </div>
      </footer>
    </>
  );
}
