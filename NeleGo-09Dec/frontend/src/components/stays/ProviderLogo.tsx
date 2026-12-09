/** Local brand assets keep the provider badges crisp and avoid external image requests. */
export default function ProviderLogo({ provider }: { provider: string }) {
  return (
    <span className={`provider-monogram ${provider}`} aria-hidden="true">
      {provider === "airbnb" ? (
        <img
          className="provider-brand-image"
          src="/brands/airbnb.svg"
          alt=""
          width={24}
          height={26}
        />
      ) : provider === "goibibo" ? (
        <img
          className="provider-brand-image"
          src="/brands/goibibo.svg"
          alt=""
          width={40}
          height={16}
        />
      ) : provider === "makemytrip" ? (
        // Frame the official red “my” symbol from its transparent wordmark.
        <svg className="provider-brand-symbol" viewBox="477 53 344 344" focusable="false">
          <image href="/brands/makemytrip.png" width="1406" height="440" />
        </svg>
      ) : (
        "B."
      )}
    </span>
  );
}
