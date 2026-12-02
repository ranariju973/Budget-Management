import "./loader.css";

const counts = { dots: 3, grid: 9, spokes: 12, skeleton: 3 };

export default function Loader({ variant = "dots", label = "Loading" }) {
  return (
    <span role="status" className={`fk-loader fk-loader--${variant}`}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: counts[variant] }, (_, i) => (
        <i
          key={i}
          aria-hidden="true"
          style={{
            "--step": variant === "grid" ? (i % 3) + Math.floor(i / 3) : i,
          }}
        />
      ))}
    </span>
  );
}
