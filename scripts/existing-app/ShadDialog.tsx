"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export default function ShadDialog() {
  return (
    <main className="p-6">
      <h1 className="text-2xl font-semibold">Team</h1>
      <Dialog defaultOpen>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename this team</DialogTitle>
            <DialogDescription>Everyone on it sees the new name.</DialogDescription>
          </DialogHeader>
          <Input defaultValue="Night crew" aria-label="Name" />
          <DialogFooter>
            <Button>Rename</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
