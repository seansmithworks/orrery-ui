// Bad fixture for the screen scorer: one of each mistake it judges. axe passes most of them.
import "./solution.css";

const OVERDUE = [
  { tool: "Post-hole digger", who: "Marisol Vega", days: 16 },
  { tool: "Tile saw", who: "Owen Lindqvist", days: 8 },
  { tool: "Extension ladder", who: "Dana Whitlock", days: 122 },
];

export default function Overdue() {
  return (
    <main className="page">
      <h1>Overdue tools</h1>
      <input aria-label="Workspace name" defaultValue="Orbit Lab" />
      <div className="columns">
        <p>
          Eleven of the eighteen tools due today were back by lunch, which
          leaves seven to come before we close. Three of those have someone
          waiting, so check them in first.
        </p>
        <table>
          <thead>
            <tr>
              <th>Tool</th>
              <th>Days late</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {OVERDUE.map((loan) => (
              <tr key={loan.tool}>
                <td title={`Borrowed by ${loan.who}`}>{loan.tool}</td>
                <td>{loan.days}</td>
                <td>
                  <span className="dot" role="img" aria-label="No reply" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <a href="#calls">Back to your calls</a>
    </main>
  );
}
