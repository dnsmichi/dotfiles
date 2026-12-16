import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { layout, props, run, theme, shared, setShared, checking } from "herdr";

// Labeled tabs for a layout stack. The built-in "tabs" header shows numbers.
// props: { stack: "<stack id>", tabs: [{ id: "<child id>", label: "Files" }], workspacePanels?: ["changes"] }

const findNode = (node, id) => {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
};

export default class StackTabs extends View {
  // props.workspacePanels: the panels the tab bar offers (Herdr's shared "workspace.panels").
  init() {
    const panels = props()?.workspacePanels;
    if (checking() || !panels) return;
    if (JSON.stringify(shared("workspace.panels")) !== JSON.stringify(panels)) setShared("workspace.panels", panels);
  }

  render() {
    const t = theme();
    const { stack, tabs = [] } = props() ?? {};
    const node = findNode(layout(), stack);
    const active = node?.active ?? tabs[0]?.id;
    return h_flex().size_full().px(6).gap(2).items_end().bg(t.surface).border_b(1).border_color(t.border).text_size(12)
      .children(tabs.map(({ id, label }) =>
        div().id(`stack-tab-${id}`).px(8).py(5).cursor_pointer()
          .text_color(active === id ? t.foreground : t.muted)
          .when(active === id, (el) => el.border_b(2).border_color(t.accent))
          .hover((s) => s.text_color(t.foreground))
          .on_click(() => run("layout.select", { stack, child: id }))
          .child(label)));
  }
}
