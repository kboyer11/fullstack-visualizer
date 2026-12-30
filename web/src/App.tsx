import Diagram from "./Diagram";
import Shop from "./Shop";

export default function App() {
  return (
    <div className="layout">
      <Shop onPurchase={() => {}} />
      <section className="inspector" aria-labelledby="inspector-title">
        <p className="eyebrow">Behind the click</p>
        <h2 id="inspector-title">How the parts work together</h2>
        <Diagram />
      </section>
    </div>
  );
}
