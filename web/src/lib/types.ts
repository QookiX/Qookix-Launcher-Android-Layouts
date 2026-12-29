export interface LayoutVersion {
  revision: number;
  buttons: number;
  joysticks: number;
  drawers: number;
  raw_size: number;
  created_at: number;
  changelog?: string;
}

export interface LayoutIndexItem {
  id: string;
  name: string;
  description: string;
  source_type: "original" | "repost" | string;
  source_url: string;
  author: string;
  qookix_user?: string;
  qookix_uid?: number;
  github_login?: string;
  github_id?: number;
  buttons: number;
  joysticks: number;
  drawers: number;
  raw_size: number;
  revision: number;
  category: string;
  device_model: string;
  screen_res: string;
  aspect_ratio: string;
  changelog: string;
  versions: LayoutVersion[];
  updated_at: number;
  ai_confidence?: number;
  ai_risk_level?: string;
}

export interface LayoutIndex {
  updated_at: number;
  count: number;
  items: LayoutIndexItem[];
}

export interface LayoutStat {
  downloads?: number;
  favorites?: number;
}

export type StatsMap = Record<string, LayoutStat>;

export interface RawPaintStyle {
  fill?: number;
  outline?: number;
  strokeDp?: number;
  cornerPercent?: number[];
  textColor?: number;
}

export interface RawAppearance {
  normal?: RawPaintStyle;
  pressed?: RawPaintStyle;
}

export interface RawControlButton {
  name?: string;
  width?: number;
  height?: number;
  widthFraction?: number;
  heightFraction?: number;
  widthRelativeToHeight?: boolean;
  heightRelativeToHeight?: boolean;
  dynamicX?: string;
  dynamicY?: string;
  bgColor?: number;
  strokeColor?: number;
  strokeWidth?: number;
  cornerRadius?: number;
  cornerRadiusTL?: number;
  cornerRadiusTR?: number;
  cornerRadiusBR?: number;
  cornerRadiusBL?: number;
  textColor?: number;
  opacity?: number;
  displayInGame?: boolean;
  displayInMenu?: boolean;
  keycodes?: number[];
  binding?: string;
  isToggle?: boolean;
  isSwipeable?: boolean;
  passThruEnabled?: boolean;
  groupId?: string;
  layer?: string;
  zOrder?: number;
  styleId?: string;
  appearance?: RawAppearance;
  darkAppearance?: RawAppearance;
}

export interface RawDrawer {
  properties?: RawControlButton;
  buttonProperties?: RawControlButton[];
  orientation?: string;
}

export interface RawJoystick {
  name?: string;
  width?: number;
  height?: number;
  dynamicX?: string;
  dynamicY?: string;
  bgColor?: number;
  strokeColor?: number;
  strokeWidth?: number;
  opacity?: number;
  displayInGame?: boolean;
  displayInMenu?: boolean;
  absolute?: boolean;
  groupId?: string;
}

export interface RawLayerDef {
  id?: string;
  name?: string;
  hide?: boolean;
  controls?: string[];
}

export interface RawLayoutJson {
  version?: number;
  scaledAt?: number;
  hideTouchControlsWithExternalInput?: boolean;
  mControlDataList?: RawControlButton[];
  mDrawerDataList?: RawDrawer[];
  mJoystickDataList?: RawJoystick[];
  layers?: RawLayerDef[];
  controlGroups?: RawLayerDef[];
  styles?: Record<string, RawAppearance | RawPaintStyle>;
}

export type SceneMode = "game" | "menu" | "all";
export type AspectPreset = {
  id: string;
  label: string;
  width: number;
  height: number;
  ratio: string;
};
