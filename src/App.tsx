import { useMemo, useState } from "react";
import ConfigurationWorkbench from "./ConfigurationWorkbench";
import {
  Activity, ArrowDownToLine, ArrowRight, BookOpen, Boxes, ChevronDown,
  CircleHelp, Clock3, Compass, FileCog, FileUp, FolderOpen,
  Gauge, Gem, Globe2, Hammer, LayoutDashboard, Search, Settings2,
  ShieldCheck, Sparkles, Swords, Users, WandSparkles, Workflow,
} from "lucide-react";

type IconType = typeof LayoutDashboard;
type Section = "Overview" | "Design Hub" | "My Projects" | "Import Center" | "Export Center" | "Documentation";

const navigation: { label: Section; icon: IconType }[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Design Hub", icon: Compass },
  { label: "My Projects", icon: FolderOpen },
  { label: "Import Center", icon: FileUp },
  { label: "Export Center", icon: ArrowDownToLine },
];
const systems = [
  { name: "Combat & Abilities", detail: "Damage, skills, cooldowns and attributes", icon: Swords, color: "violet", count: "Core gameplay" },
  { name: "Equipment", detail: "Items, rarity, upgrades and enchantments", icon: Gem, color: "amber", count: "Item systems" },
  { name: "Quests & Story", detail: "Objectives, journals and rewards", icon: BookOpen, color: "blue", count: "Content design" },
  { name: "World Systems", detail: "Regions, events, dungeons and bosses", icon: Globe2, color: "teal", count: "World design" },
  { name: "Economy", detail: "Currencies, vendors, auctions and trading", icon: Gauge, color: "green", count: "Game economy" },
  { name: "Player Systems", detail: "Characters, progression and companions", icon: Users, color: "pink", count: "Player experience" },
  { name: "Administration", detail: "Moderation, permissions and server rules", icon: ShieldCheck, color: "slate", count: "Operations" },
  { name: "Engine Settings", detail: "Global behavior and system preferences", icon: Settings2, color: "orange", count: "Configuration" },
];

function App() {
  const [section, setSection] = useState<Section>("Overview");
  const [query, setQuery] = useState("");
  const projectName = "My Aetheriam World";
  const [showProjectMenu, setShowProjectMenu] = useState(false);

  const filteredSystems = useMemo(
    () => systems.filter((system) => (system.name + " " + system.detail).toLowerCase().includes(query.toLowerCase())),
    [query],
  );

  const selectSection = (next: Section) => {
    setSection(next);
    setQuery("");
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Hammer size={21} strokeWidth={2.2} /></div>
          <div><div className="brand-name">AETHER<span>FORGE</span></div><div className="brand-caption">AETHERIAM DESIGN HUB</div></div>
        </div>

        <button className="project-switcher" onClick={() => setShowProjectMenu(!showProjectMenu)} aria-expanded={showProjectMenu}>
          <div className="project-avatar">A</div>
          <div className="project-meta"><strong>{projectName}</strong><span>Configuration workspace</span></div>
          <ChevronDown size={15} className="muted-icon" />
        </button>
        {showProjectMenu && <div className="project-popover"><strong>Current workspace</strong><span>{projectName}</span><small>Project switching will be available when project management is implemented.</small></div>}

        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navigation.map(({ label, icon: Icon }) => (
            <button key={label} className={section === label ? "nav-item active" : "nav-item"} onClick={() => selectSection(label)}>
              <Icon size={17} /><span>{label}</span>{label === "Design Hub" && <span className="nav-count">8</span>}
            </button>
          ))}
        </nav>
        <div className="nav-label systems-label">YOUR TOOLKIT</div>
        <button className="nav-item" onClick={() => selectSection("Documentation")}><BookOpen size={17} /><span>Guides & documentation</span></button>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17}/></div><strong>Need a hand?</strong><p>Learn how to shape your Aetheriam experience.</p><button onClick={() => selectSection("Documentation")}>Explore guides <ArrowRight size={13}/></button></div>
          <div className="user-row"><div className="user-avatar">K</div><div><strong>KnuckleWarStudios</strong><span>Workspace owner</span></div><button aria-label="Workspace settings" onClick={() => selectSection("My Projects")}><Settings2 size={16}/></button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{section}</strong></div>
          <div className="top-actions">
            <div className="version-pill"><span className="status-dot"/><span>Aetheriam</span><b>1.21.11</b></div>
            <button className="icon-button" aria-label="Documentation" onClick={() => selectSection("Documentation")}><CircleHelp size={18}/></button>
            <div className="top-avatar">K</div>
          </div>
        </header>

        <div className="page-content">
          {section === "Overview" && <>
            <div className="welcome-row">
              <div><div className="eyebrow"><Sparkles size={13}/> YOUR CREATIVE WORKSPACE</div><h1>Bring your world <span>to life.</span></h1><p className="page-subtitle">Design, configure, and shape every part of your Aetheriam experience — all in one place.</p></div>
              <div className="welcome-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orb-core"><Hammer size={35}/></div><Sparkles className="spark spark-one" size={17}/><Gem className="spark spark-two" size={16}/></div>
            </div>

            <section className="stats-grid" aria-label="Workspace summary">
              <div className="stat-card"><div className="stat-icon purple"><Boxes size={18}/></div><div className="stat-copy"><span>Design categories</span><strong>08</strong><small>Ready to explore</small></div></div>
              <div className="stat-card"><div className="stat-icon blue"><FileCog size={18}/></div><div className="stat-copy"><span>Configuration files</span><strong>—</strong><small>Not imported yet</small></div></div>
              <div className="stat-card"><div className="stat-icon green"><ShieldCheck size={18}/></div><div className="stat-copy"><span>Validation status</span><strong className="stat-word">Not checked</strong><small>Import a project to begin</small></div></div>
              <div className="stat-card"><div className="stat-icon orange"><Clock3 size={18}/></div><div className="stat-copy"><span>Last edited</span><strong className="stat-word">New workspace</strong><small>Ready when you are</small></div></div>
            </section>

            <section className="section-heading"><div><div className="eyebrow">THE DESIGN HUB</div><h2>What would you like to shape?</h2><p>Choose a system to explore its configuration panels.</p></div><button className="text-link" onClick={() => selectSection("Design Hub")}>View all systems <ArrowRight size={15}/></button></section>
            <div className="system-grid">
              {systems.slice(0, 6).map(({ name, detail, icon: Icon, color, count }) => (
                <button className="system-card" key={name} onClick={() => selectSection("Design Hub")}>
                  <div className="system-card-top"><div className={`system-icon ${color}`}><Icon size={19}/></div><span className="system-kicker">{count}</span></div>
                  <strong>{name}</strong><p>{detail}</p><div className="card-open">Explore panel <ArrowRight size={14}/></div>
                </button>
              ))}
            </div>

            <section className="bottom-grid">
              <div className="getting-started panel">
                <div className="panel-title"><div><div className="eyebrow">GETTING STARTED</div><h3>Make this workspace yours</h3></div><WandSparkles size={20}/></div>
                <div className="step-row"><div className="step-number">01</div><div><strong>Bring in your configuration</strong><p>Import an existing Aetheriam configuration ZIP to start from what you already have.</p></div><button onClick={() => selectSection("Import Center")} aria-label="Go to import center"><ArrowRight size={17}/></button></div>
                <div className="step-row"><div className="step-number">02</div><div><strong>Shape your systems</strong><p>Use focused panels to adjust gameplay, content, progression, and more.</p></div><button onClick={() => selectSection("Design Hub")} aria-label="Go to design hub"><ArrowRight size={17}/></button></div>
                <div className="step-row"><div className="step-number">03</div><div><strong>Validate and export</strong><p>Check your settings, then generate files ready for your server.</p></div><button onClick={() => selectSection("Export Center")} aria-label="Go to export center"><ArrowRight size={17}/></button></div>
              </div>
              <div className="workspace-note panel"><div className="note-art"><Workflow size={24}/><Sparkles size={14}/></div><div className="eyebrow">BUILT FOR CREATORS</div><h3>Your server.<br/>Your vision.</h3><p>AetherForge turns complex configuration into a clear, visual creative process. No command memorization. No YAML editing required.</p><div className="note-footer"><span><ShieldCheck size={14}/> File-first workflow</span><span><Activity size={14}/> Version-aware design</span></div></div>
            </section>
          </>}

          {section === "Design Hub" && <><div className="page-heading"><div className="eyebrow">CONFIGURATION STUDIO</div><h1>Design <span>Hub.</span></h1><p className="page-subtitle">Explore the systems that make your Aetheriam world unique. Each category will have its own focused visual editor.</p></div><div className="search-row"><div className="search-box"><Search size={17}/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a system or setting..." aria-label="Search design systems"/></div><span className="result-count">{filteredSystems.length} categories</span></div><div className="system-grid all-systems">{filteredSystems.map(({name,detail,icon:Icon,color,count})=><button className="system-card" key={name} onClick={()=>setQuery(name)}><div className="system-card-top"><div className={`system-icon ${color}`}><Icon size={19}/></div><span className="system-kicker">{count}</span></div><strong>{name}</strong><p>{detail}</p><div className="card-open">Panel framework planned <ArrowRight size={14}/></div></button>)}</div>{filteredSystems.length===0&&<div className="empty-state">No systems match “{query}”. Try another search.</div>}</>}

          {(section === "Import Center" || section === "Export Center") ? <ConfigurationWorkbench mode={section === "Import Center" ? "import" : "export"} /> : section !== "Overview" && section !== "Design Hub" && <div className="placeholder-page"><div className="placeholder-icon">{section === "Import Center" ? <FileUp/> : section === "Export Center" ? <ArrowDownToLine/> : section === "My Projects" ? <FolderOpen/> : <BookOpen/>}</div><div className="eyebrow">AETHERFORGE WORKSPACE</div><h1>{section}<span>.</span></h1><p>{section === "Import Center" ? "Bring an existing Aetheriam configuration into your design workspace. ZIP and individual YAML import are planned for this area." : section === "Export Center" ? "Generate validated configuration files and downloadable packages. Export will become available once a configuration has been imported or created." : section === "My Projects" ? "Organize separate Aetheriam configuration projects and keep each world's design work together." : "Guides, setting explanations, and version-specific configuration references will live here."}</p><div className="coming-soon"><Sparkles size={15}/> Foundation stage · This workspace is being built</div><button className="primary-button" onClick={() => selectSection("Overview")}>Back to overview <ArrowRight size={15}/></button></div>}
          <footer className="page-footer"><span> AETHERFORGE <span className="footer-dot">·</span> AN INDEPENDENT KNUCKLEWARSTUDIOS TOOL</span><span>Configuration files only <span className="footer-dot">·</span> No live server connection</span></footer>
        </div>
      </main>
    </div>
  );
}

export default App;