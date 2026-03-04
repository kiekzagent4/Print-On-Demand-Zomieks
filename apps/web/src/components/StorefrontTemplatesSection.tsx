import type { StorefrontTemplate } from "../types";

type StorefrontTemplatesSectionProps = {
  templateName: string;
  defaultTemplates: StorefrontTemplate[];
  storefrontTemplates: StorefrontTemplate[];
  onTemplateNameChange: (value: string) => void;
  onSaveTemplate: () => void;
  onApplyTemplate: (templateId: string) => void;
};

export function StorefrontTemplatesSection({
  templateName,
  defaultTemplates,
  storefrontTemplates,
  onTemplateNameChange,
  onSaveTemplate,
  onApplyTemplate
}: StorefrontTemplatesSectionProps) {
  return (
    <section className="card">
      <h2>Storefront Templates</h2>
      <label>Template name</label>
      <input value={templateName} onChange={(event) => onTemplateNameChange(event.target.value)} />
      <div className="actions">
        <button type="button" onClick={onSaveTemplate}>
          Save current as template
        </button>
      </div>
      <h3>Default templates</h3>
      {defaultTemplates.length === 0 && <p>No defaults found.</p>}
      {defaultTemplates.map((template) => (
        <div key={template.id} className="actions">
          <p>{template.name}</p>
          <button type="button" onClick={() => onApplyTemplate(template.id)}>
            Apply
          </button>
        </div>
      ))}
      <h3>My templates</h3>
      {storefrontTemplates.length === 0 && <p>No saved templates yet.</p>}
      {storefrontTemplates.map((template) => (
        <div key={template.id} className="actions">
          <p>{template.name}</p>
          <button type="button" onClick={() => onApplyTemplate(template.id)}>
            Apply
          </button>
        </div>
      ))}
    </section>
  );
}
