import { ButtonLink } from "../components/Button";
import { useDocumentTitle } from "../lib/hooks";

export function NotFound() {
  useDocumentTitle("Not found · Ebb");
  return (
    <section className="container not-found">
      <h1>This page drifted out to sea.</h1>
      <p>There is nothing at this address. Head back to the start, or open a new order.</p>
      <div className="actions-row">
        <ButtonLink href="#/" variant="tide" size="lg">
          Home
        </ButtonLink>
        <ButtonLink href="#/new" variant="tinted" size="lg">
          New order
        </ButtonLink>
      </div>
    </section>
  );
}
