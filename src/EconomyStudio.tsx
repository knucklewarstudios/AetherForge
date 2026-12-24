import { Coins } from "lucide-react";
import type { ImportedConfigFile } from "./config/engine";
import EconomyEditor from "./EconomyEditor";

type Props = { file: ImportedConfigFile; onContentChange: (content: string) => void };

export default function EconomyStudio({ file, onContentChange }: Props) {
  const hasEconomy = file.sections.some((section) => section.key === "economy");
  if (!hasEconomy) return null;

  return (
    <section className="economy-studio" aria-label="Economy Studio">
      <div className="economy-studio-heading">
        <div className="economy-studio-icon"><Coins size={20} /></div>
        <div>
          <div className="eyebrow">ECONOMY STUDIO</div>
          <h2>Economy</h2>
          <p>Configure the currencies, rewards, and vendor commerce that support Aetheriam’s player economy.</p>
        </div>
      </div>
      <EconomyEditor file={file} onContentChange={onContentChange} />
    </section>
  );
}
