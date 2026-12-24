// orrery-brand: germane
// Germane: a seed vault's counting desk, built from the Orrery kit. app.css holds the dishes, the label block and the sheet's
// layout; the list, the charts, the numbers, the form and the frame are kit parts with no style of their own.
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import {
  AppShell, Button, Card, Dialog, Field, Figure, Gauge, Grid, Heading, Icon, LineChart, NavList, NumberInput, Page, PageHeader,
  Sidebar, Split, Stack, Table, Tabs, Text, type TableSort,
} from "../../../kit";
import "../../../kit/kit.css";
import "./app.css";
import { LOTS, PASS_MARK, SEEDS, STATUS_WORD, TODAY, curve, nextCount, normal, record, remaining, status, type Lot, type Status } from "./data";
import { Dishes } from "./Dishes";

const VIEWS: { id: string; label: string; has: (s: Status) => boolean }[] = [
  { id: "all", label: "All", has: () => true },
  { id: "due", label: "Count today", has: (s) => s === "due" },
  { id: "growing", label: "Growing", has: (s) => s === "running" },
  { id: "finished", label: "Finished", has: (s) => s === "passed" || s === "failed" },
];
const MARK: Partial<Record<Status, "check" | "close">> = { passed: "check", failed: "close" };

export default function Germane() {
  const [lots, setLots] = useState(LOTS);
  const [openId, setOpenId] = useState(LOTS[0]!.id);
  const [counting, setCounting] = useState(false);
  const page = useRef<HTMLDivElement>(null), opener = useRef<HTMLElement>(null);
  const open = lots.find((l) => l.id === openId)!;
  const due = lots.filter((l) => status(l) === "due");

  const count = (event: MouseEvent<HTMLElement>) => {
    opener.current = event.currentTarget;
    setCounting(true);
  };

  return (
    <AppShell
      sidebar={
        <Sidebar header={<span className="gm-wordmark">Germane</span>} footer={<Text size="s">Mara Quill, Room 2</Text>}>
          <NavList.Root aria-label="Main">
            <NavList.Section>
              <NavList.Item href="#germination" current count={due.length || undefined}>Germination</NavList.Item>
              <NavList.Item href="#vault">Vault</NavList.Item>
              <NavList.Item href="#collections">Collections</NavList.Item>
              <NavList.Item href="#reports">Reports</NavList.Item>
            </NavList.Section>
          </NavList.Root>
        </Sidebar>
      }
    >
      <Page ref={page} tabIndex={-1} className="gm-page">
        <PageHeader
          size="l"
          title={due.length === 0 ? "Every tray is counted" : `${due.length} ${due.length === 1 ? "tray" : "trays"} to count today`}
          description={`${TODAY}, Room 2 at 20 °C`}
          actions={
            due.length > 0 && (
              <Button
                variant="primary"
                onClick={(event) => {
                  if (status(open) !== "due") setOpenId(due[0]!.id);
                  count(event);
                }}
              >
                Count next tray
              </Button>
            )
          }
        />
        <Split side={<Sheet lot={open} onCount={count} />}>
          <Lots lots={lots} openId={openId} onOpen={setOpenId} />
        </Split>
        <Dialog.Root open={counting} onOpenChange={setCounting}>
          {/* The header's button goes with the last tray, so focus moves to the page when the button that opened this is gone. */}
          <Dialog.Popup finalFocus={() => (opener.current?.isConnected ? opener.current : page.current)}>
            <CountForm
              key={`${open.id}-${open.counts.length}`}
              lot={open}
              onSave={(n, a) => {
                setLots((all) => all.map((l) => (l.id === open.id ? record(l, n, a) : l)));
                setCounting(false);
              }}
            />
          </Dialog.Popup>
        </Dialog.Root>
      </Page>
    </AppShell>
  );
}

function Lots({ lots, openId, onOpen }: { lots: Lot[]; openId: string; onOpen: (id: string) => void }) {
  const [sort, setSort] = useState<TableSort>("none");
  const sorted = sort === "none" ? lots : [...lots].sort((a, b) => (normal(a) - normal(b)) * (sort === "ascending" ? 1 : -1));
  return (
    <Tabs.Root defaultValue="all">
      <Tabs.List aria-label="Trays">
        {VIEWS.map((v) => (
          <Tabs.Tab className="gm-tab" key={v.id} value={v.id}>{`${v.label} ${lots.filter((l) => v.has(status(l))).length}`}</Tabs.Tab>
        ))}
      </Tabs.List>
      {VIEWS.map((v) => {
        const rows = sorted.filter((l) => v.has(status(l)));
        return (
          <Tabs.Panel key={v.id} value={v.id}>
            {rows.length === 0 ? (
              <Text tone="muted">No trays here.</Text>
            ) : (
              <Table.Root aria-label={v.label}>
                <Table.Head>
                  <Table.Row>
                    <Table.Header>Lot</Table.Header>
                    <Table.Header className="gm-wide">Number</Table.Header>
                    <Table.Header numeric className="gm-wide">Day</Table.Header>
                    <Table.Header numeric sort={sort} onSort={() => setSort(sort === "descending" ? "ascending" : "descending")}>Up</Table.Header>
                    <Table.Header>Status</Table.Header>
                  </Table.Row>
                </Table.Head>
                <Table.Body>
                  {rows.map((l) => (
                    <Table.Row key={l.id} selected={l.id === openId}>
                      <Table.Cell>
                        <Button variant="quiet" className="gm-lot" aria-current={l.id === openId || undefined} onClick={() => onOpen(l.id)}>
                          <span className="gm-lot__name"><i>{l.latin}</i> <span className="gm-lot__more">{l.common}<span className="gm-narrow">{`, ${l.id}`}</span></span></span>
                        </Button>
                      </Table.Cell>
                      <Table.Cell className="gm-wide">{l.id}</Table.Cell>
                      <Table.Cell numeric className="gm-wide">{l.day}</Table.Cell>
                      <Table.Cell numeric>
                        <span className="gm-up">
                          <span>{`${normal(l)}%`}</span>
                          <span className="gm-wide"><Trend lot={l} /></span>
                        </span>
                      </Table.Cell>
                      <Table.Cell><StatusWord status={status(l)} /></Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            )}
          </Tabs.Panel>
        );
      })}
    </Tabs.Root>
  );
}

/** The run of counts against the pass mark, every lot on one scale of 0 to 100. */
function Trend({ lot }: { lot: Lot }) {
  const d = `M${curve(lot).map((p) => `${(p.day / 28) * 72} ${24 - (p.total / SEEDS) * 24}`).join("L")}`;
  return (
    <svg className="gm-trend" viewBox="0 -1 72 26" aria-hidden="true">
      <path className="gm-trend__pass" d={`M0 ${24 - (PASS_MARK / SEEDS) * 24}H72`} />
      <path className="gm-trend__line" d={d} />
    </svg>
  );
}

function StatusWord({ status: s }: { status: Status }) {
  const mark = MARK[s];
  return (
    <Text tone={s === "running" ? "muted" : "default"}>
      <span className="gm-status">{mark && <Icon name={mark} size={16} />} {STATUS_WORD[s]}</span>
    </Text>
  );
}

function Sheet({ lot, onCount }: { lot: Lot; onCount: (event: MouseEvent<HTMLElement>) => void }) {
  const s = status(lot), points = curve(lot), today = lot.counts.at(-1)?.day === lot.day, next = nextCount(lot), up = normal(lot);
  // On a phone the sheet lies under the list, so opening a lot brings it up.
  const sheet = useRef<HTMLDivElement>(null), shown = useRef(lot.id);
  useEffect(() => {
    if (shown.current === lot.id) return;
    shown.current = lot.id;
    if (sheet.current!.getBoundingClientRect().top > window.innerHeight * 0.6) sheet.current!.scrollIntoView({ block: "start" });
  }, [lot.id]);
  return (
    <Card.Root ref={sheet} render={<section />} aria-labelledby="open-lot" className="gm-sheet">
      <Card.Header>
        <div className="gm-sheet__head">
          <Stack gap={4}>
            <Heading level={2} id="open-lot"><i>{lot.latin}</i></Heading>
            <Text tone="muted">{`${lot.common}, ${lot.id}, day ${lot.day}`}</Text>
          </Stack>
          {(s === "due" || today) && <Button onClick={onCount}>{today ? "Correct count" : "Count tray"}</Button>}
        </div>
      </Card.Header>
      <Card.Body>
        <Stack gap={24}>
          <Grid>
            <Dishes lot={lot} />
            <Stack>
              <Figure value={up / SEEDS} format={{ style: "percent" }} size="display" label={up >= PASS_MARK ? "Up" : `Up, ${PASS_MARK - up} more to pass`} />
              <LineChart
                data={points}
                x={(p) => p.day}
                y={(p) => p.total}
                yDomain={[0, 100]}
                xDomain={[0, lot.day]}
                area
                values
                mark={PASS_MARK}
                markLabel={`Pass mark ${PASS_MARK}%`}
                highlight={points.length - 1}
                xMark={lot.day}
                xTicks={[...points.map((p) => [p.day, p.day === 0 ? "Sown" : p.day] as const), ...(points.at(-1)!.day < lot.day ? [[lot.day, `Today, ${lot.day}`] as const] : [])]}
                summary={`${lot.latin}, seedlings up by day, ${up} by day ${points.at(-1)!.day}`}
                table={{ x: "Day", y: "Up" }}
              />
            </Stack>
            <Stack>
              <Table.Root aria-label="Counts so far">
                <Table.Head>
                  <Table.Row>
                    <Table.Header>Counted</Table.Header>
                    <Table.Header numeric>Normal</Table.Header>
                    <Table.Header numeric>Abnormal</Table.Header>
                    <Table.Header numeric>Up</Table.Header>
                  </Table.Row>
                </Table.Head>
                <Table.Body>
                  {lot.counts.map((c) => (
                    <Table.Row key={c.day}>
                      <Table.Cell>{`Day ${c.day}`}</Table.Cell>
                      <Table.Cell numeric>{c.was !== undefined && <><s className="gm-was">{c.was}</s> </>}{c.normal}</Table.Cell>
                      <Table.Cell numeric>{c.wasAbnormal !== undefined && <><s className="gm-was">{c.wasAbnormal}</s> </>}{c.abnormal}</Table.Cell>
                      <Table.Cell numeric><b className="gm-total">{points.find((p) => p.day === c.day)!.total}</b></Table.Cell>
                    </Table.Row>
                  ))}
                  {s === "due" && (
                    <Table.Row>
                      <Table.Cell>{`Day ${lot.day}`}</Table.Cell>
                      <Table.Cell numeric colSpan={3}><b className="gm-total">Count today</b></Table.Cell>
                    </Table.Row>
                  )}
                </Table.Body>
              </Table.Root>
              {s === "running" && next && <Text tone="muted">{`Next count on day ${next}`}</Text>}
            </Stack>
            {/* The paper tag that travels with the lot. */}
            <dl className="gm-tag">
              <div><dt className="gm-tag__name"><i>{lot.latin}</i></dt></div>
              {[["Collector", lot.collector], ["Place", lot.place], ["Collected", lot.collected]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
            </dl>
          </Grid>
        </Stack>
      </Card.Body>
    </Card.Root>
  );
}

function CountForm({ lot, onSave }: { lot: Lot; onSave: (normal: number, abnormal: number) => void }) {
  const last = lot.counts.at(-1), fix = last?.day === lot.day ? last : undefined;
  const [up, setUp] = useState<number | null>(fix ? fix.normal : null);
  const [bad, setBad] = useState<number | null>(fix ? fix.abnormal : 0);
  const [tried, setTried] = useState(false);
  const free = remaining(lot) + (fix ? fix.normal + fix.abnormal : 0), before = normal(lot) - (fix?.normal ?? 0);
  const left = free - (up ?? 0) - (bad ?? 0), over = left < 0;
  const upError = over ? `${-left} more than the ${free} seeds left` : tried && up === null ? "Type how many, 0 or more" : null;
  const badError = tried && bad === null ? "Type how many, 0 or more" : null;
  const total = before + (up ?? 0);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (up !== null && bad !== null && !over) onSave(up, bad);
  };
  return (
    <form noValidate onSubmit={submit} className="gm-form">
      <Dialog.Header>
        <Dialog.Title>{`Count ${lot.latin}, day ${lot.day}`}</Dialog.Title>
        <Dialog.CloseIcon />
      </Dialog.Header>
      <div className="gm-fields">
        <Field.Root invalid={upError !== null}>
          <Field.Label>Normal seedlings today</Field.Label>
          <NumberInput min={0} placeholder="0" value={up} onValueChange={setUp} />
          <Field.Error match={upError !== null}>{upError}</Field.Error>
        </Field.Root>
        <Field.Root invalid={badError !== null}>
          <Field.Label>Abnormal today</Field.Label>
          <NumberInput min={0} placeholder="0" value={bad} onValueChange={setBad} />
          <Field.Error match={badError !== null}>{badError}</Field.Error>
        </Field.Root>
      </div>
      {/* The gauge fills in as the numbers are typed. */}
      <Gauge
        aria-label="Seedlings up"
        value={before}
        adding={up ?? 0}
        max={SEEDS}
        tone="positive"
        mark={PASS_MARK}
        markLabel={`Pass mark ${PASS_MARK}%`}
        label={over ? undefined : `${left} seeds left after this`}
        valueText={over ? undefined : `${total}% up`}
      />
      <Dialog.Actions>
        <Dialog.Close>Cancel</Dialog.Close>
        <Button variant="primary" type="submit">Save count</Button>
      </Dialog.Actions>
    </form>
  );
}
