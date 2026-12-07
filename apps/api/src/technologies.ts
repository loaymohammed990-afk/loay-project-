// A group and item form the stable identity, even when labels are duplicated.
export function technologyEntries(skills: any): any[] {
  return (skills?.groups || []).flatMap((group: any) =>
    group.items.map((item: any) => ({ ...item, id: `${group.id}/${item.id}`, group })),
  );
}
