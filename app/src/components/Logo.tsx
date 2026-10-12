/** Ebb mark and lowercase wordmark. Links home. The mark is served from public/. */
export function Logo() {
  return (
    <a href="#/" className="logo" aria-label="Ebb home">
      <img src="/ebb-mark.svg" alt="" width={32} height={32} />
      <span className="logo-word">ebb</span>
    </a>
  );
}
