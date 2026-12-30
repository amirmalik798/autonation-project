export default function ApiHome() {
  return (
    <main style={{ maxWidth: 720, margin: "12vh auto", padding: 24, lineHeight: 1.7 }}>
      <p style={{ color: "#ec343d", fontSize: 12, letterSpacing: ".16em", fontWeight: 700 }}>AUTONATION RWANDA</p>
      <h1 style={{ fontSize: 38, marginBottom: 8 }}>Backend API</h1>
      <p style={{ color: "#a3adbb" }}>The API service is running. Use the endpoints below to check service health and access homepage data.</p>
      <ul style={{ paddingLeft: 20, color: "#d6dce5" }}>
        <li><a href="/api/health" style={{ color: "#ff686f" }}>/api/health</a> — service and database status</li>
        <li><a href="/api/vehicles?featured=true" style={{ color: "#ff686f" }}>/api/vehicles?featured=true</a> — featured vehicle data</li>
      </ul>
    </main>
  );
}
