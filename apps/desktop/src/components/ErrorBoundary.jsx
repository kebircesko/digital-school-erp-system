import { Component } from "react";
import { t } from "../services/i18n.js";

// Gabimi në një faqe nuk e zbraz tërë aplikacionin; menyja mbetet e përdorshme.
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <section className="card empty" role="alert">
        <h3>{t("Diçka shkoi keq në këtë faqe")}</h3>
        <p>{t("Provoni përsëri ose hapni një faqe tjetër nga menyja.")}</p>
        <button
          className="primary"
          onClick={() =>
            this.props.reload
              ? window.location.reload()
              : this.setState({ failed: false })
          }
        >
          {t("Provo përsëri")}
        </button>
      </section>
    );
  }
}
