export default function CreateExperimentLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="正在载入 AI 实验设计台"
      style={{
        minHeight: "calc(100dvh - 68px)",
        padding: "clamp(28px, 5vw, 56px) clamp(20px, 4.5vw, 80px)",
        background: "var(--av-bg, #101010)",
        color: "var(--av-text, #f5f5f5)",
        display: "grid",
        alignContent: "start",
        gap: "18px",
        maxWidth: "1080px",
        margin: "0 auto",
      }}
    >
      <div style={{ width: "min(300px, 60%)", height: "32px", background: "#242424", borderRadius: "3px" }} />
      <div style={{ width: "100%", height: "160px", border: "1px solid #262626", background: "#161616", borderRadius: "4px" }} />
    </main>
  );
}
