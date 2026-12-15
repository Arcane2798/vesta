// brand.js — the VESTA logo and the yellow waves on the login page.
// Colours come from theme.js, so they follow light/dark mode.
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { colors, MIDNIGHT, scheme, SUNBURST, themedStyles } from '../theme';


// The VESTA mark: a hard hat over a gear (redrawn from the user's chosen logo).
// badge = circle colour, mark = hat + gear colour. The two slits in the hat are
// painted in the badge colour, so they look cut out.
const MARK = 'M382.0 362.0 L382.1 355.1 L382.5 348.3 L383.1 341.6 L384.0 335.1 L385.0 328.7 L386.3 322.5 L387.9 316.5 L389.6 310.6 L391.5 304.9 L393.6 299.3 L395.9 293.9 L398.4 288.7 L401.1 283.6 L404.0 278.8 L407.0 274.1 L410.2 269.6 L413.5 265.4 L417.0 261.3 L420.6 257.4 L424.4 253.7 L428.3 250.2 L432.3 247.0 L436.4 243.9 L440.6 241.1 L445.0 238.5 L449.4 236.1 L453.9 234.0 L458.5 232.1 L463.2 230.4 L468.0 229.0 L512.0 204.0 L556.0 229.0 L560.8 230.4 L565.5 232.1 L570.1 234.0 L574.6 236.1 L579.0 238.5 L583.4 241.1 L587.6 243.9 L591.7 247.0 L595.7 250.2 L599.6 253.7 L603.4 257.4 L607.0 261.3 L610.5 265.4 L613.8 269.6 L617.0 274.1 L620.0 278.8 L622.9 283.6 L625.6 288.7 L628.1 293.9 L630.4 299.3 L632.5 304.9 L634.4 310.6 L636.1 316.5 L637.7 322.5 L639.0 328.7 L640.0 335.1 L640.9 341.6 L641.5 348.3 L641.9 355.1 L642.0 362.0 Z M366.0 362.0 L658.0 362.0 L660.8 362.4 L663.5 363.5 L665.8 365.2 L667.5 367.5 L668.6 370.2 L669.0 373.0 L668.6 375.8 L667.5 378.5 L665.8 380.8 L663.5 382.5 L660.8 383.6 L658.0 384.0 L366.0 384.0 L363.2 383.6 L360.5 382.5 L358.2 380.8 L356.5 378.5 L355.4 375.8 L355.0 373.0 L355.4 370.2 L356.5 367.5 L358.2 365.2 L360.5 363.5 L363.2 362.4 L366.0 362.0 Z M454.0 403.0 L452.3 406.9 L450.9 411.0 L449.8 415.1 L448.9 419.3 L448.3 423.5 L448.0 427.8 L448.0 432.1 L448.3 436.4 L448.9 440.6 L449.7 444.8 L450.9 448.9 L452.3 453.0 L453.9 456.9 L455.9 460.7 L458.0 464.4 L460.5 467.9 L463.1 471.3 L466.0 474.5 L469.1 477.4 L472.3 480.2 L475.8 482.8 L479.4 485.1 L483.1 487.1 L487.0 488.9 L491.0 490.5 L495.1 491.7 L499.2 492.7 L503.5 493.4 L507.7 493.9 L512.0 494.0 L516.3 493.9 L520.5 493.4 L524.8 492.7 L528.9 491.7 L533.0 490.5 L537.0 488.9 L540.9 487.1 L544.6 485.1 L548.2 482.8 L551.7 480.2 L554.9 477.4 L558.0 474.5 L560.9 471.3 L563.5 467.9 L566.0 464.4 L568.1 460.7 L570.1 456.9 L571.7 453.0 L573.1 448.9 L574.3 444.8 L575.1 440.6 L575.7 436.4 L576.0 432.1 L576.0 427.8 L575.7 423.5 L575.1 419.3 L574.2 415.1 L573.1 411.0 L571.7 406.9 L570.0 403.0 L616.6 403.0 L618.0 409.4 L619.1 415.9 L619.7 422.4 L620.0 429.0 L619.9 435.5 L619.3 442.1 L618.4 448.6 L617.1 455.0 L615.4 461.3 L613.3 467.6 L610.8 473.6 L608.0 479.6 L604.8 485.3 L601.2 490.8 L597.4 496.1 L593.2 501.2 L588.7 506.0 L584.0 510.5 L578.9 514.7 L573.7 518.7 L568.2 522.2 L562.5 525.5 L556.6 528.4 L550.5 530.9 L544.3 533.1 L538.0 534.8 L531.6 536.2 L525.1 537.2 L518.6 537.8 L512.0 538.0 L505.4 537.8 L498.9 537.2 L492.4 536.2 L486.0 534.8 L479.7 533.1 L473.5 530.9 L467.4 528.4 L461.5 525.5 L455.8 522.2 L450.3 518.7 L445.1 514.7 L440.0 510.5 L435.3 506.0 L430.8 501.2 L426.6 496.1 L422.8 490.8 L419.2 485.3 L416.0 479.6 L413.2 473.6 L410.7 467.6 L408.6 461.3 L406.9 455.0 L405.6 448.6 L404.7 442.1 L404.1 435.5 L404.0 429.0 L404.3 422.4 L404.9 415.9 L406.0 409.4 L407.4 403.0 Z M490.0 528.0 L534.0 528.0 L534.0 562.0 L490.0 562.0 Z M565.7 514.9 L596.9 483.7 L620.9 507.8 L589.8 538.9 Z M427.1 483.7 L458.3 514.9 L434.2 538.9 L403.1 507.8 Z M380.0 403.0 L424.0 403.0 L424.0 448.0 L380.0 448.0 Z M600.0 403.0 L644.0 403.0 L644.0 448.0 L600.0 448.0 Z';
const SLITS = 'M461.0 233.0 L477.0 226.0 L494.0 314.0 Z M547.0 226.0 L563.0 233.0 L530.0 314.0 Z';

export function Logo({ size = 54, badge = colors.accent, mark = colors.onAccent }) {
  return (
    <Svg width={size} height={size} viewBox="224 95 576 576">
      <Circle cx="512" cy="383" r="288" fill={badge} />
      <Path d={MARK} fill={mark} />
      <Path d={SLITS} fill={badge} />
    </Svg>
  );
}

// Small blob in the top-right corner of the login page
export function CornerWave({ width = 130, height = 100 }) {
  return (
    <View style={{ position: 'absolute', top: 0, right: 0, width, height }} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="120 0 110 100" preserveAspectRatio="none">
        <Path d="M120 0 H230 V70 C205 95 175 55 150 70 C130 82 125 40 120 0 Z" fill={colors.accentMid} />
      </Svg>
    </View>
  );
}

// Thin wave along the bottom of the login page
export function ThinBottomWave({ height = 40 }) {
  return (
    <View style={[s.abs, { bottom: 0, height }]} pointerEvents="none">
      <Svg width="100%" height="100%" viewBox="0 423 230 47" preserveAspectRatio="none">
        <Path d="M0 470 H230 V445 C195 428 160 458 115 440 C70 423 35 452 0 436 Z" fill={colors.accent} />
      </Svg>
    </View>
  );
}

const s = themedStyles(() => ({
  abs: { position: 'absolute', left: 0, right: 0 },
}));

// Colours of the loading and lock screens: a full yellow page in light mode,
// a Midnight page with yellow touches in dark mode.
export function brandScreen() {
  const dark = scheme === 'dark';
  return {
    bg: dark ? MIDNIGHT : SUNBURST,
    text: dark ? '#ffffff' : MIDNIGHT,
    sub: dark ? '#9aa3b0' : '#5c4a08',
    pill: dark ? SUNBURST : MIDNIGHT, // dots and the fingerprint button
    onPill: dark ? MIDNIGHT : SUNBURST,
  };
}
