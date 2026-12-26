import { useRef, useState, type KeyboardEvent } from 'react';
import { Reorder, useDragControls } from 'motion/react';
import { GripVertical, X } from 'lucide-react';
import { addModels, ANY_MODEL, moveModel } from '@/lib/modelChain';
import { noteOn } from '@/lib/modelGuide';
import type { ModelList } from '@/lib/useInstalledModels';
import { cn } from '@/lib/utils';
import { CrossFade } from './CrossFade';
import { ModelPicker } from './ModelPicker';
import { ModelPresets } from './ModelPresets';
import { SmoothHeight } from './SmoothHeight';

const SETTLE = { type: 'spring', visualDuration: 0.3, bounce: 0.2 } as const;
const KEY_MOVES: Record<string, number> = { ArrowUp: -1, ArrowDown: 1 };
const ROW_BUTTON = 'flex size-11 shrink-0 items-center justify-center rounded-full text-foreground/60 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50';

interface ModelChainProps {
  // In the order they are asked.
  models: string[];
  // What the service offers.
  list: ModelList;
  saveFailed: boolean;
  onChange: (models: string[]) => void;
}

/** The models a message goes to, one after the other: dragged into order, taken out, or added to. */
export function ModelChain({ models, list, saveFailed, onChange }: ModelChainProps) {
  // The order while a row is held. It is saved when the row is let go.
  const [dragged, setDragged] = useState<string[] | null>(null);
  // Counts the lists chosen as a whole. Their rows fade in together: gliding to their new places, they would cross over each other.
  const [listsChosen, setListsChosen] = useState(0);
  const [announcement, setAnnouncement] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const order = dragged ?? models;
  const offered = list.models?.map(({ name }) => name);

  function focusLater(selector: string): void {
    requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(selector)?.focus());
  }

  function move(name: string, by: number): void {
    const next = moveModel(models, name, by);
    if (next === models) return;
    onChange(next);
    setAnnouncement(`${name}, now ${next.indexOf(name) + 1} of ${next.length}`);
    // Moving an element in the page takes the focus from it.
    focusLater(`[data-model="${CSS.escape(name)}"] [data-move]`);
  }

  function remove(name: string): void {
    const next = models.filter((other) => other !== name);
    const neighbour = next[Math.min(models.indexOf(name), next.length - 1)];
    onChange(next);
    setAnnouncement(`${name} removed`);
    focusLater(neighbour === undefined ? '[aria-haspopup=dialog]' : `[data-model="${CSS.escape(neighbour)}"] [data-remove]`);
  }

  function chooseList(next: string[]): void {
    setListsChosen((count) => count + 1);
    onChange(next);
  }

  return (
    <div ref={rootRef} className="relative mt-1.5">
      {offered && <ModelPresets models={models} offered={offered} onChange={chooseList} />}
      <div className="relative mt-1.5">
        <SmoothHeight openAtRest>
          <CrossFade phase={String(listsChosen)}>
            <Reorder.Group as="ol" axis="y" values={order} onReorder={setDragged} aria-label="Models, in the order they are asked">
              {order.map((name, i) => (
                <ModelRow
                  key={name}
                  name={name}
                  order={order}
                  place={i + 1}
                  isAny={name === ANY_MODEL && offered?.includes(ANY_MODEL) === true}
                  isUnlisted={offered !== undefined && !offered.includes(name)}
                  onDrop={() => {
                    if (dragged && dragged.join() !== models.join()) onChange(dragged);
                    setDragged(null);
                  }}
                  onMove={(by) => move(name, by)}
                  onRemove={() => remove(name)}
                />
              ))}
            </Reorder.Group>
          </CrossFade>
        </SmoothHeight>
      </div>
      <div className="pt-2.5">
        <ModelPicker chosen={models} list={list} saveFailed={saveFailed} onAdd={(names) => onChange(addModels(models, names))} onRemove={(name) => onChange(models.filter((other) => other !== name))} />
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

interface ModelRowProps {
  name: string;
  order: string[];
  place: number;
  isAny: boolean;
  isUnlisted: boolean;
  onDrop: () => void;
  onMove: (by: number) => void;
  onRemove: () => void;
}

function ModelRow({ name, order, place, isAny, isUnlisted, onDrop, onMove, onRemove }: ModelRowProps) {
  const controls = useDragControls();
  const [held, setHeld] = useState(false);
  const detail = isAny ? `${name}: the service picks` : isUnlisted ? "Not on this service's list" : noteOn(name);

  function moveByKey(event: KeyboardEvent): void {
    const by = KEY_MOVES[event.key];
    if (by === undefined) return;
    event.preventDefault();
    onMove(by);
  }

  return (
    <Reorder.Item
      value={name}
      data-model={name}
      // Only the handle drags, so a touch anywhere else on the row still scrolls the page.
      dragListener={false}
      dragControls={controls}
      // Without this, a row would also glide after anything that opens or closes above the list.
      layoutDependency={order}
      transition={SETTLE}
      onDragStart={() => setHeld(true)}
      onDragEnd={() => {
        setHeld(false);
        onDrop();
      }}
      className={cn('group/model relative -mx-3 flex min-h-13 items-center rounded-xl pl-3 transition-[background-color,box-shadow] duration-150', held && 'bg-group-selected shadow-lg')}
    >
      <span className="w-7 shrink-0 text-sm text-foreground/70 tabular-nums">{place}</span>
      <div className={cn('flex min-w-0 flex-1 items-center self-stretch before:absolute before:top-0 before:right-3 before:left-10 before:h-px before:bg-border group-first/model:before:hidden', held && 'before:hidden')}>
        <span className="min-w-0 flex-1 py-2 leading-5">
          <span className="line-clamp-2 font-medium wrap-anywhere">{isAny ? 'Any other model' : name}</span>
          {detail && <span className="block text-xs text-foreground/70">{detail}</span>}
        </span>
        <button type="button" data-remove="" aria-label={`Remove ${name}`} title="Remove" className={ROW_BUTTON} onClick={onRemove}>
          <X className="size-4 stroke-[2.4]" aria-hidden="true" />
        </button>
        {order.length > 1 && (
          <button
            type="button"
            data-move=""
            aria-label={`Move ${name}, ${place} of ${order.length}. Use the arrow keys.`}
            title="Drag to change the order"
            className={cn(ROW_BUTTON, 'touch-none', held ? 'cursor-grabbing!' : 'cursor-grab!')}
            onPointerDown={(event) => controls.start(event)}
            onKeyDown={moveByKey}
          >
            <GripVertical className="size-4.5 stroke-[2.2]" aria-hidden="true" />
          </button>
        )}
      </div>
    </Reorder.Item>
  );
}
