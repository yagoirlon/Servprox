type LogoVariant = "auto" | "light" | "dark";
type LogoSize = "compact" | "medium" | "large";

export function ServProxLogo({ variant = "auto", size = "medium", className = "" }: {
  variant?: LogoVariant;
  size?: LogoSize;
  className?: string;
}) {
  return (
    <span className={`sp-logo sp-logo--${size} sp-logo--${variant} ${className}`} role="img" aria-label="ServProx">
      {variant !== "dark" && <img className="sp-logo-light" src="/brand/servprox-logo.svg" width={299} height={76} alt="" aria-hidden="true" />}
      {variant !== "light" && <img className="sp-logo-dark" src="/brand/servprox-logo-inverse.svg" width={299} height={76} alt="" aria-hidden="true" />}
    </span>
  );
}
