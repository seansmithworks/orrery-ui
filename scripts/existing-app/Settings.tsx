"use client";

// A page the app already had: a card with a form, a table, plain tags, and the app's own colors by name.
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export default function Settings() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-6">
      <h1 className="text-2xl font-semibold tracking-tight">Workspace settings, billing and who can see each project</h1>
      <p>
        Plain words with a <a href="#more">plain link</a>, <code>some code</code>, <strong>weight</strong> and a{" "}
        <time dateTime="2026-12-24">24 December 2026</time> date that wraps onto a second line at this width.
      </p>
      <p className="house-note font-mono text-sm">A note in the app&apos;s own colors.</p>
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>What the rest of the team sees.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="name">Name</Label>
            <Input id="name" defaultValue="Ana Ortiz" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="mail">Email</Label>
            <Input id="mail" placeholder="ana@example.com" />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox id="weekly" defaultChecked />
            <Label htmlFor="weekly">Weekly summary</Label>
          </div>
        </CardContent>
        <CardFooter className="gap-2">
          <Button>Save</Button>
          <Button variant="outline">Cancel</Button>
          <Button variant="ghost">Reset</Button>
          <Button variant="destructive">Delete</Button>
        </CardFooter>
      </Card>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Invoice</TableHead>
            <TableHead>State</TableHead>
            <TableHead className="text-right">Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {[["1001", "Paid", "$111.10"], ["1002", "Open", "$987.65"]].map(([id, state, total]) => (
            <TableRow key={id}>
              <TableCell>{id}</TableCell>
              <TableCell>
                <Badge variant={state === "Paid" ? "secondary" : "default"}>{state}</Badge>
              </TableCell>
              <TableCell className="text-right">{total}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center gap-3">
        <span className="bg-accent text-accent-foreground rounded-md px-2 py-1">Accent</span>
        <span className="bg-muted text-muted-foreground rounded-md px-2 py-1">Muted</span>
        <button className="rounded-md border px-2 py-1">Plain button</button>
        <select className="border">
          <option>Plain select</option>
        </select>
        <input type="checkbox" defaultChecked aria-label="Plain checkbox" />
        <input type="date" defaultValue="2026-12-24" aria-label="Plain date" />
      </div>
      <ul className="list-disc pl-6">
        <li>First</li>
        <li>Second</li>
      </ul>
      <textarea className="h-16 w-full border" defaultValue={"A box\nthat\nscrolls\nits\nown\nwords"} aria-label="Plain box" />
    </main>
  );
}
