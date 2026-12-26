// Every kind of plain element a markdown renderer hands a Message, as react-markdown with remark-gfm and
// markdown-to-jsx (jobs/chat/Markdown.tsx) write them.
export function RichText() {
  return (
    <>
      <h1>Rotate the staging keys</h1>
      <p>
        Two of the five are <strong>older than ninety days</strong>.<sup>1</sup> The <a href="#policy">rotation policy</a> says
        they go first, and <code>ORBIT_KEY</code> is read in two places.
      </p>
      <h2>What to do today</h2>
      <ol>
        <li>Create the new key.</li>
        <li>
          Redeploy what reads it:
          <ul>
            <li>the invoice worker</li>
            <li>the settings page</li>
          </ul>
        </li>
        <li>Revoke the old one.</li>
      </ol>
      <blockquote>
        <p>A key nobody rotates is a key nobody owns.</p>
      </blockquote>
      <h3>From the command line</h3>
      <pre>
        <code className="language-bash">
          {"orbit keys create --project staging\norbit keys revoke --project staging --older-than 90d --except-newest 1 --confirm\n"}
        </code>
      </pre>
      <table>
        <thead>
          <tr>
            <th>Key</th>
            <th>Read by</th>
            <th>Last rotated</th>
            <th>Owner</th>
            <th style={{ textAlign: "right" }}>Days</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>staging-main</td>
            <td>Invoice worker, settings page</td>
            <td>September 2</td>
            <td>Platform</td>
            <td style={{ textAlign: "right" }}>114</td>
          </tr>
          <tr>
            <td>staging-read</td>
            <td>Reports</td>
            <td>December 1</td>
            <td>Data</td>
            <td style={{ textAlign: "right" }}>24</td>
          </tr>
        </tbody>
      </table>
      <h4>Still open</h4>
      <ul className="contains-task-list">
        <li className="task-list-item">
          <input type="checkbox" disabled defaultChecked /> New key made
        </li>
        <li className="task-list-item">
          <input type="checkbox" disabled /> Old key revoked, once every service reads the new one
        </li>
      </ul>
      <hr />
      <p>
        The log is at https://logs.example.com/staging/2026/12/25/rotation/a8f5f167f44f4964e6c998dee827110c/output
        and it stays there for thirty days, so there is time to read it.
      </p>
      <footer>
        <div>1: Counted on December 25, by the day each one was made.</div>
      </footer>
    </>
  );
}
