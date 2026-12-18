export default function RoomLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="正在进入实验室"
      style={{
        minHeight: "calc(100dvh - 68px)",
        padding: "clamp(24px, 4vw, 48px) clamp(20px, 4.5vw, 72px)",
        background: "var(--av-bg, #101010)",
        color: "var(--av-text, #f5f5f5)",
        display: "grid",
        gridTemplateRows: "auto 1fr",
        gap: "20px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px" }}>
        <div style={{ width: "min(280px, 55%)", height: "28px", background: "#242424", borderRadius: "3px" }} />
        <div style={{ width: "120px", height: "28px", background: "#1e1e1e", borderRadius: "3px" }} />
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) min(320px, 32vw)",
          gap: "18px",
          minHeight: "52vh",
        }}
      >
        <div style={{ border: "1px solid #262626", background: "#151515", borderRadius: "4px" }} />
        <div style={{ border: "1px solid #262626", background: "#171717", borderRadius: "4px" }} />
      </div>
    </main>
  );
}
