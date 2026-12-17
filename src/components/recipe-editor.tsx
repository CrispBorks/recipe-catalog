import * as React from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { BookmarkIcon, Loader2Icon, PlusIcon, XIcon } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CatalogKeyPrompt } from "@/components/catalog-key-prompt";
import { useRecipes } from "@/hooks/use-recipes";
import { assembleRecipe, authorize, saveRecipe, type Recipe } from "@/lib/recipes";
import { cn } from "@/lib/utils";

const KNOWN_TAGS = [
  "breakfast", "lunch", "dinner", "snack", "baking", "beef", "poultry",
  "seafood", "pasta", "vegetarian", "vegan", "gluten-free", "quick",
  "meal-prep", "roast", "kids",
];

type FormValues = {
  title: string;
  time: string;
  servings: string;
  ingredients: { qty: string; unit: string; name: string }[];
  steps: { text: string }[];
  notes: { text: string }[];
};

/** Recipe → the all-strings shape the form works in. Always leaves at least
 *  one row of ingredients and steps so there's something to type into. */
function toFormValues(recipe: Recipe): FormValues {
  return {
    title: recipe.title,
    time: recipe.time !== undefined ? String(recipe.time) : "",
    servings: recipe.servings !== undefined ? String(recipe.servings) : "",
    ingredients: recipe.ingredients?.length
      ? recipe.ingredients.map((i) => ({
          qty: i.qty === undefined || i.qty === null ? "" : String(i.qty),
          unit: i.unit ?? "",
          name: i.name,
        }))
      : [{ qty: "", unit: "", name: "" }],
    steps: recipe.steps?.length
      ? recipe.steps.map((text) => ({ text }))
      : [{ text: "" }],
    notes: (recipe.notes ?? []).map((text) => ({ text })),
  };
}

/** Edits one recipe in place. The id is deliberately not editable: it's the
 *  recipe's URL and its key in the database, and saving under a new id would
 *  leave the old recipe behind as a duplicate rather than renaming it. */
export function RecipeEditor({
  recipe,
  onCancel,
  onSaved,
}: {
  recipe: Recipe;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { refresh } = useRecipes();
  const [catalogKey, setCatalogKey] = React.useState("");
  const [needsKey, setNeedsKey] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [tags, setTags] = React.useState<string[]>(recipe.tags ?? []);
  const [customTags, setCustomTags] = React.useState<string[]>(recipe.tags ?? []);
  const [newTag, setNewTag] = React.useState("");
  /** What to save again once the key has been typed in — the recipe itself,
   *  not a closure, so the retry doesn't see stale state. */
  const pending = React.useRef<Recipe | null>(null);

  const form = useForm<FormValues>({
    defaultValues: toFormValues(recipe),
    mode: "onSubmit",
  });
  const { register, handleSubmit, formState } = form;

  const ingredients = useFieldArray({ control: form.control, name: "ingredients" });
  const steps = useFieldArray({ control: form.control, name: "steps" });
  const notes = useFieldArray({ control: form.control, name: "notes" });

  const allTags = React.useMemo(
    () => [...new Set([...KNOWN_TAGS, ...customTags])].sort(),
    [customTags],
  );

  const toggleTag = (tag: string) =>
    setTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );

  const addCustomTag = () => {
    const value = newTag.trim().toLowerCase();
    if (!value) return;
    setCustomTags((prev) => [...new Set([...prev, value])]);
    setTags((prev) => [...new Set([...prev, value])]);
    setNewTag("");
  };

  const save = async (updated: Recipe) => {
    pending.current = updated;
    setSaving(true);
    const result = await saveRecipe(updated);
    setSaving(false);

    if (!result.ok) {
      // Not signed in on this device yet — ask, rather than reporting an
      // error for something the next few seconds can fix.
      if (result.unauthorized) {
        setNeedsKey(true);
        return;
      }
      toast.error(result.error);
      return;
    }

    setNeedsKey(false);
    pending.current = null;
    refresh();
    toast.success(`"${updated.title}" updated.`);
    onSaved();
  };

  const onSubmit = (values: FormValues) =>
    save(
      assembleRecipe({
        id: recipe.id,
        title: values.title,
        time: values.time,
        servings: values.servings,
        tags,
        ingredients: values.ingredients,
        steps: values.steps.map((s) => s.text),
        notes: values.notes.map((n) => n.text),
      }),
    );

  /** Signs in, then finishes the save that was interrupted. */
  const submitKey = async () => {
    setSaving(true);
    const result = await authorize(catalogKey.trim());
    setSaving(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setNeedsKey(false);
    setCatalogKey("");
    if (pending.current) await save(pending.current);
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-8">
      <Section title="Recipe details">
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr]">
          <Field label="Title" error={formState.errors.title?.message}>
            {(id) => (
              <Input
                id={id}
                {...register("title", { required: "Give the recipe a title." })}
                aria-invalid={!!formState.errors.title}
              />
            )}
          </Field>
          <Field label="Time (minutes)" error={formState.errors.time?.message}>
            {(id) => (
              <Input
                id={id}
                {...register("time", {
                  validate: (v) =>
                    !v.trim() ||
                    (Number.isFinite(Number(v)) && Number(v) > 0) ||
                    "Use a positive number of minutes, or leave it blank.",
                })}
                inputMode="numeric"
                aria-invalid={!!formState.errors.time}
              />
            )}
          </Field>
          <Field label="Servings" error={formState.errors.servings?.message}>
            {(id) => (
              <Input
                id={id}
                {...register("servings", {
                  validate: (v) =>
                    !v.trim() ||
                    (Number.isFinite(Number(v)) && Number(v) > 0) ||
                    "Use a positive number, or leave it blank.",
                })}
                inputMode="numeric"
                aria-invalid={!!formState.errors.servings}
              />
            )}
          </Field>
        </div>

        <div className="mt-4 flex flex-col gap-1.5" role="group" aria-label="Tags">
          <span className="label-mono text-muted-foreground">Tags</span>
          <div className="flex flex-wrap gap-1.5">
            {allTags.map((tag) => {
              const active = tags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTag(tag)}
                  className={cn(
                    "label-mono rounded-full border px-2.5 py-1 transition-colors",
                    "focus-visible:ring-[3px] focus-visible:ring-ring/40 focus-visible:outline-none",
                    active
                      ? "border-foreground bg-primary text-primary-foreground"
                      : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground",
                  )}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex max-w-xs gap-2">
            <Input
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomTag();
                }
              }}
              placeholder="Add a new tag…"
              aria-label="Add a new tag"
            />
            <Button type="button" variant="outline" onClick={addCustomTag}>
              Add
            </Button>
          </div>
        </div>
      </Section>

      <Section
        title="Ingredients"
        hint='Leave "qty" blank for things like "salt to taste." Rows with no name are dropped.'
      >
        <div className="flex flex-col gap-2">
          {ingredients.fields.map((field, index) => (
            <div key={field.id} className="flex items-start gap-2">
              <Input
                {...register(`ingredients.${index}.qty`)}
                placeholder="2"
                inputMode="decimal"
                className="w-16 shrink-0 font-mono"
                aria-label={`Quantity ${index + 1}`}
              />
              <Input
                {...register(`ingredients.${index}.unit`)}
                placeholder="tbsp"
                className="w-20 shrink-0 font-mono"
                aria-label={`Unit ${index + 1}`}
              />
              <Input
                {...register(`ingredients.${index}.name`)}
                placeholder="olive oil"
                aria-label={`Ingredient ${index + 1}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:text-destructive"
                aria-label={`Remove ingredient ${index + 1}`}
                disabled={ingredients.fields.length <= 1}
                onClick={() => ingredients.remove(index)}
              >
                <XIcon />
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3 self-start"
          onClick={() => ingredients.append({ qty: "", unit: "", name: "" })}
        >
          <PlusIcon />
          Add ingredient
        </Button>
      </Section>

      <Section title="Steps" hint="One step per box, in order.">
        <div className="flex flex-col gap-2">
          {steps.fields.map((field, index) => (
            <div key={field.id} className="flex items-start gap-2">
              <span className="meta-mono mt-2.5 grid size-5 shrink-0 place-items-center rounded-full border border-border text-muted-foreground">
                {index + 1}
              </span>
              <Textarea
                {...register(`steps.${index}.text`)}
                rows={2}
                aria-label={`Step ${index + 1}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:text-destructive"
                aria-label={`Remove step ${index + 1}`}
                disabled={steps.fields.length <= 1}
                onClick={() => steps.remove(index)}
              >
                <XIcon />
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3 self-start"
          onClick={() => steps.append({ text: "" })}
        >
          <PlusIcon />
          Add step
        </Button>
      </Section>

      <Section
        title="Notes"
        hint="YouTube links get embedded automatically."
      >
        <div className="flex flex-col gap-2">
          {notes.fields.map((field, index) => (
            <div key={field.id} className="flex items-start gap-2">
              <Textarea
                {...register(`notes.${index}.text`)}
                rows={2}
                aria-label={`Note ${index + 1}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted-foreground hover:text-destructive"
                aria-label={`Remove note ${index + 1}`}
                onClick={() => notes.remove(index)}
              >
                <XIcon />
              </Button>
            </div>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-3 self-start"
          onClick={() => notes.append({ text: "" })}
        >
          <PlusIcon />
          Add note
        </Button>
      </Section>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>
          {saving ? <Loader2Icon className="animate-spin" /> : <BookmarkIcon />}
          {saving ? "Saving…" : "Save changes"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
      </div>

      {needsKey && (
        <CatalogKeyPrompt
          value={catalogKey}
          onChange={setCatalogKey}
          busy={saving}
          onSubmit={() => void submitKey()}
        />
      )}
    </form>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col">
      <h2 className="label-mono border-b border-border pb-2 text-muted-foreground">
        {title}
      </h2>
      {hint && <p className="mt-3 text-[13px] text-muted-foreground">{hint}</p>}
      <div className="mt-4 flex flex-col">{children}</div>
    </section>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = React.useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="label-mono text-muted-foreground">
        {label}
      </Label>
      {children(id)}
      {error && <span className="text-[12px] text-destructive">{error}</span>}
    </div>
  );
}
