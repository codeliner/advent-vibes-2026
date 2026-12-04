/**
 * Converts a PascalCase/camelCase name to kebab-case. Single source of truth.
 *   "WhoHasASpot"     -> "who-has-a-spot"
 *   "AddTodo"         -> "add-todo"
 *   "JSONParser"      -> "json-parser"
 *   "Crm.CreateUser"  -> "crm-create-user"
 */
export function toKebab(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .join('-')
    .toLowerCase();
}
