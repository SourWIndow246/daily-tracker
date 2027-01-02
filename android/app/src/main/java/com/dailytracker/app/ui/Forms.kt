@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.dailytracker.app.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dailytracker.app.core.DateKey
import com.dailytracker.app.core.date
import com.dailytracker.app.core.dateKeyOf
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

private val SHORT = DateTimeFormatter.ofPattern("EEE d MMM yyyy", Locale.UK)
private val DAY_MONTH = DateTimeFormatter.ofPattern("d MMM", Locale.UK)
fun DateKey.long(): String = date().format(SHORT)
fun DateKey.short(): String = date().format(DAY_MONTH)

/** What a form in a sheet can do to its sheet. `closing` stops a second tap from saving twice. */
class SheetActions(val closing: Boolean, val close: () -> Unit)

/** How many forms and questions are open: news that can wait does not come up over them. */
var openForms by mutableIntStateOf(0)
    private set

@Composable
fun Busy() = DisposableEffect(Unit) { openForms++; onDispose { openForms-- } }

@Composable
fun FormSheet(title: String, onClosed: () -> Unit, content: @Composable ColumnScope.(SheetActions) -> Unit) {
    Busy()
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var closing by remember { mutableStateOf(false) }
    val close = {
        closing = true
        scope.launch { state.hide() }.invokeOnCompletion { onClosed() }
        Unit
    }
    // A long form stops under the clock instead of sliding behind it.
    ModalBottomSheet(onClosed, Modifier.statusBarsPadding(), sheetState = state, shape = RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp), containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
        dragHandle = { Box(Modifier.padding(top = 10.dp, bottom = 4.dp).size(36.dp, 4.dp).background(MaterialTheme.colorScheme.outlineVariant, CircleShape)) }) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).imePadding().padding(start = 16.dp, end = 16.dp, bottom = 24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(title, Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge)
                IconButton(close) { Icon(Lines.Close, "Close", Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
            content(SheetActions(closing, close))
        }
    }
}

/** A text box with its name above it. */
@Composable
fun Field(
    label: String?, value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, error: String? = null, hint: String? = null, placeholder: String? = null,
    single: Boolean = true, lines: Int = 1, keys: KeyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences), actions: KeyboardActions = KeyboardActions.Default,
    look: VisualTransformation = VisualTransformation.None, focus: Boolean = false, side: (@Composable () -> Unit)? = null,
) = Column(modifier) {
    val c = MaterialTheme.colorScheme
    var focused by remember { mutableStateOf(false) }
    val asked = remember { FocusRequester() }
    if (focus) {
        var done by rememberSaveable { mutableStateOf(false) }
        val window = LocalWindowInfo.current
        // The keyboard only answers a window that is in front.
        LaunchedEffect(Unit) { if (!done) { snapshotFlow { window.isWindowFocused }.first { it }; asked.requestFocus(); done = true } }
    }
    if (label != null) Text(label, Modifier.padding(bottom = 6.dp).clearAndSetSemantics {}, style = MaterialTheme.typography.labelLarge)
    val edge by animateColorAsState(if (error != null) c.error else if (focused) c.primary else c.outline.copy(alpha = 0.75f), label = "edge")
    BasicTextField(
        value, onChange, Modifier.fillMaxWidth().focusRequester(asked).onFocusChanged { focused = it.isFocused }.semantics { (label ?: placeholder)?.let { contentDescription = it }; error?.let { error(it) } },
        enabled, textStyle = MaterialTheme.typography.bodyLarge.copy(color = c.onSurface), singleLine = single, minLines = lines, keyboardOptions = keys, keyboardActions = actions,
        visualTransformation = look, cursorBrush = SolidColor(c.primary),
    ) { inner ->
        Row(
            Modifier.heightIn(min = 46.dp).background(c.surface, MaterialTheme.shapes.medium).border(if (focused) 1.8.dp else 1.dp, edge, MaterialTheme.shapes.medium).padding(start = 13.dp, end = if (side == null) 13.dp else 2.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.weight(1f).padding(vertical = 11.dp)) {
                if (value.isEmpty() && placeholder != null) Text(placeholder, Modifier.clearAndSetSemantics {}, color = c.onSurfaceVariant)
                inner()
            }
            side?.invoke()
        }
    }
    (error ?: hint)?.let { Text(it, Modifier.padding(top = 5.dp), color = if (error != null) c.error else c.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
}

/**
 * What a field with a limit keeps of a change. A paste keeps the part that fits, except in a number,
 * where half would be a wrong one. Text already over the limit may shrink, but is never cut.
 */
internal fun keptOf(old: String, new: String, max: Int, words: Boolean): String {
    if (new.length <= maxOf(max, old.length)) return new
    val head = old.commonPrefixWith(new)
    val tail = old.drop(head.length).commonSuffixWith(new.drop(head.length))
    val room = max - head.length - tail.length
    if (!words || room <= 0) return old
    return head + new.substring(head.length, new.length - tail.length).take(room).let { if (it.last().isHighSurrogate()) it.dropLast(1) else it } + tail
}

/** `focus` opens the keyboard on it; `onDone` is what the keyboard's Done key does. */
@Composable
fun Input(
    label: String, value: String, max: Int, error: String? = null, hint: String? = null,
    type: KeyboardType = KeyboardType.Text, focus: Boolean = false, onDone: (() -> Unit)? = null, onChange: (String) -> Unit,
) = Field(
    label, value, { new -> keptOf(value, new, max, type == KeyboardType.Text).let { if (it != value) onChange(it) } }, error = error, hint = hint, focus = focus,
    keys = KeyboardOptions(KeyboardCapitalization.Sentences, keyboardType = type, imeAction = if (onDone != null) ImeAction.Done else ImeAction.Unspecified),
    actions = if (onDone == null) KeyboardActions.Default else KeyboardActions(onDone = { onDone() }),
)

@Composable
fun <T> Choices(label: String, options: List<Pair<T, String>>, value: T, onPick: (T) -> Unit) = Column {
    Text(label, Modifier.padding(bottom = 2.dp), style = MaterialTheme.typography.labelLarge)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { (id, text) -> FilterChip(id == value, { onPick(id) }, { Text(text) }) }
    }
}

/** One of the usual names, or a new one. `value` is the chosen name; blank while a new one is being typed. */
@Composable
fun NamePicker(label: String, newLabel: String, options: List<String>, value: String, error: String?, onChange: (String) -> Unit) {
    var fresh by rememberSaveable { mutableStateOf(false) }
    Choices(label, (options + value).filter { it.isNotBlank() && (!fresh || it in options) }.distinct().map { it as String? to it } + (null to newLabel), if (fresh) null else value) {
        fresh = it == null
        onChange(it.orEmpty())
    }
    if (fresh) Input("Name", value, 30, error) { onChange(it) }
}

@Composable
fun DateField(label: String, value: DateKey?, month: String? = null, error: String? = null, from: DateKey? = null, until: DateKey? = null, onChange: (DateKey) -> Unit) {
    var picking by remember { mutableStateOf(false) }
    Column {
        Text(label, Modifier.padding(bottom = 6.dp), style = MaterialTheme.typography.labelLarge)
        PickBox(value?.long() ?: "Pick a date", Lines.Calendar) { picking = true }
        error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
    }
    if (picking) {
        // The picker works in UTC midnights.
        val state = rememberDatePickerState(
            value?.date()?.atStartOfDay(ZoneOffset.UTC)?.toInstant()?.toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) = dateKeyOf(utcTimeMillis, ZoneOffset.UTC).let { (month == null || it.startsWith(month)) && (from == null || it >= from) && (until == null || it <= until) }
            },
        )
        DatePickerDialog(
            { picking = false },
            confirmButton = { TextButton({ picking = false; state.selectedDateMillis?.let { onChange(dateKeyOf(it, ZoneOffset.UTC)) } }) { Text("Set") } },
            dismissButton = { TextButton({ picking = false }) { Text("Cancel") } },
        ) { DatePicker(state) }
    }
}

/** A box that opens a picker. */
@Composable
fun PickBox(text: String, icon: ImageVector, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(MaterialTheme.colorScheme.surface).border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.75f), MaterialTheme.shapes.medium)
        .clickable(role = Role.Button, onClick = onClick).heightIn(min = 46.dp).padding(horizontal = 13.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    Text(text, Modifier.weight(1f))
    Icon(icon, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
}

/** The name of a screen with what can be done there; `onBack` makes it a page inside one. */
@Composable
fun ScreenTitle(title: String, subtitle: String? = null, onBack: (() -> Unit)? = null, action: @Composable RowScope.() -> Unit = {}) = Row(
    Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
) {
    if (onBack != null) IconButton(onBack, Modifier.offset(x = (-10).dp)) { Icon(Lines.Back, "Back", Modifier.size(22.dp)) }
    Column(Modifier.weight(1f).offset(x = if (onBack != null) (-12).dp else 0.dp)) {
        Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
        subtitle?.let { Muted(it) }
    }
    action()
}

/** A button's icon and word. */
@Composable
fun Label(icon: ImageVector, text: String) {
    Icon(icon, null, Modifier.size(17.dp))
    Text(text, Modifier.padding(start = 7.dp))
}

@Composable
fun Empty(title: String, text: String, button: String? = null, onClick: () -> Unit = {}) = Panel(title) {
    Muted(text)
    if (button != null) Button(onClick, Modifier.padding(top = 12.dp)) { Text(button) }
}

/** A number under its name. */
@Composable
fun Figure(label: String, value: String, modifier: Modifier = Modifier, color: androidx.compose.ui.graphics.Color = MaterialTheme.colorScheme.onSurface) = Column(modifier) {
    Muted(label)
    Rolling(value, color = color, style = MaterialTheme.typography.titleLarge.copy(fontSize = 19.sp))
}
