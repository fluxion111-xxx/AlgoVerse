export default function StudyLoading() {
  return (
    <main
      aria-busy="true"
      aria-label="正在载入课程内容"
      style={{
        minHeight: "calc(100dvh - 68px)",
        padding: "clamp(28px, 5vw, 64px) clamp(20px, 5vw, 86px)",
        background: "var(--av-bg, #101010)",
        color: "var(--av-text, #f5f5f5)",
        display: "grid",
        alignContent: "start",
        gap: "20px",
        maxWidth: "1120px",
        margin: "0 auto",
      }}
    >
      <div style={{ width: "120px", height: "14px", background: "#232323", borderRadius: "2px" }} />
      <div style={{ width: "min(420px, 75%)", height: "38px", background: "#262626", borderRadius: "3px" }} />
      <div style={{ width: "min(560px, 90%)", height: "16px", background: "#1e1e1e", borderRadius: "2px" }} />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: "16px",
          marginTop: "12px",
        }}
      >
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              height: "148px",
              border: "1px solid #262626",
              background: "#161616",
              borderRadius: "4px",
            }}
          />
        ))}
      </div>
    </main>
  );
}
