import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { theme } from "herdr";

export default class HerdrUsage extends View {
  render() {
    const t = theme();
    return v_flex().w(520).p(20).gap(16).bg(t.surface).text_color(t.foreground)
      .child(h_flex().items_center().justify_between()
        .child(div().text_size(17).font_semibold().child("Herdr Usage"))
        .child(div().text_size(12).text_color(t.muted).child("Esc to close")))
      .child(v_flex().h(180).items_center().justify_center()
        .rounded(8).border(1).border_color(t.border).bg(t.background)
        .text_size(13).text_color(t.muted).child("Nothing to show yet"));
  }
}
