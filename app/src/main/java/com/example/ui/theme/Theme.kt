package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val KureselDengeDarkColorScheme =
  darkColorScheme(
    primary = TacticalTeal,
    onPrimary = DarkInk,
    primaryContainer = PanelElevated,
    onPrimaryContainer = WarmInk,
    secondary = CommandGold,
    onSecondary = DarkInk,
    tertiary = StrategicCrimson,
    onTertiary = WarmInk,
    background = OceanDeep,
    onBackground = WarmInk,
    surface = PanelDark,
    onSurface = WarmInk,
    surfaceVariant = PanelElevated,
    onSurfaceVariant = SoftMist,
    error = StrategicCrimson,
    onError = WarmInk,
  )

@Composable
fun MyApplicationTheme(
  content: @Composable () -> Unit,
) {
  MaterialTheme(
    colorScheme = KureselDengeDarkColorScheme,
    typography = Typography,
    content = content,
  )
}
