import "./Words.css";
export function Words({ text, start = 0 }: { text: string; start?: number }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <span key={i}>
          {i > 0 && " "}
          <span
            className="word"
            style={{ "--i": start + i } as React.CSSProperties}
            onAnimationEnd={e => e.currentTarget.classList.add("is-word-done")}
          >
            {w}
          </span>
        </span>
      ))}
    </>
  );
}
