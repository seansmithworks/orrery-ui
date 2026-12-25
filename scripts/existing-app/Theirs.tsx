"use client";

// The app's own parts that the new page shows next to Orrery's. On a page of their own first, before Orrery is added.
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export default function Theirs() {
  return (
    <div data-shot="shad">
      <Card>
        <CardHeader>
          <CardTitle>The app&apos;s card</CardTitle>
        </CardHeader>
        <CardContent className="flex gap-2">
          <Input defaultValue="Ana Ortiz" aria-label="Name" />
          <Button>Save</Button>
          <Button variant="outline">Cancel</Button>
        </CardContent>
      </Card>
    </div>
  );
}
