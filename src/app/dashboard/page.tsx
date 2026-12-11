const modules = [
  { name: "HR & Payroll", icon: "01", description: "People, teams, and payroll" },
  { name: "Sales & CRM", icon: "02", description: "Customers and sales pipeline" },
  { name: "Accounts", icon: "03", description: "Your financial operations" },
  { name: "Inventory", icon: "04", description: "Stock and warehouse control" },
  { name: "Manufacturing", icon: "05", description: "Production planning" },
  { name: "Logistics", icon: "06", description: "Movement and delivery" },
];

export default function DashboardPage() {
  return (
    <div className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Welcome to SmartERP</h1>
          <p className="muted">
            Your workspace is ready. Set up your organization and teams to get started.
          </p>
        </div>
        <span className="date-chip">Workspace</span>
      </div>

      <section className="welcome-card">
        <div>
          <span className="welcome-kicker">YOUR BUSINESS, IN SYNC</span>
          <h2>A clear view of your operations starts here.</h2>
          <p>
            SmartERP brings your core business activities into one place.
            Organization and company setup will be available from the sidebar.
          </p>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <span className="art-ring ring-one" />
          <span className="art-ring ring-two" />
          <span className="art-square" />
        </div>
      </section>

      <div className="section-heading">
        <div>
          <h2>Business modules</h2>
          <p className="muted">Your ERP, organized around the way you work.</p>
        </div>
        <span className="coming-label">Pages rolling out in stages</span>
      </div>
      <section className="module-grid" aria-label="Business modules">
        {modules.map((module) => (
          <article className="module-card" key={module.name}>
            <span className="module-icon">{module.icon}</span>
            <h3>{module.name}</h3>
            <p>{module.description}</p>
            <span className="module-status">Coming soon</span>
          </article>
        ))}
      </section>
    </div>
  );
}
