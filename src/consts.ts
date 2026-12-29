// 将所有全局数据放入此文件中。
// 您可以使用 `import` 关键字在站点的任何位置导入此数据。

export const SITE_TITLE = "LynkXu's Blog";
export const SIDEBAR_QUOTE_LINES = ['道阻且长，行则将至', '行而不辍，未来可期'] as const;
export const SITE_DESCRIPTION = SIDEBAR_QUOTE_LINES.join('');
export const SITE_AUTHOR = 'LynkXu';

/** 是否在 header 导航中显示「项目」入口。页面 `/works` 仍可直接访问。 */
export const SHOW_WORKS_NAV = false;
