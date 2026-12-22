@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.dailytracker.nativeapp.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.dailytracker.nativeapp.core.DateKey
import com.dailytracker.nativeapp.core.date
import com.dailytracker.nativeapp.core.dateKeyOf
import com.dailytracker.nativeapp.core.key
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.launch

private val SHORT = DateTimeFormatter.ofPattern("EEE d MMM yyyy", Locale.UK)
private val DAY_MONTH = DateTimeFormatter.ofPattern("d MMM", Locale.UK)
fun DateKey.long(): String = date().format(SHORT)
fun DateKey.short(): String = date().format(DAY_MONTH)

/** What a form in a sheet can do to its sheet. `closing` stops a second tap from saving twice. */
class SheetActions(val closing: Boolean, val close: () -> Unit)

@Composable
fun FormSheet(title: String, onClosed: () -> Unit, content: @Composable ColumnScope.(SheetActions) -> Unit) {
    val state = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scope = rememberCoroutineScope()
    var closing by remember { mutableStateOf(false) }
    ModalBottomSheet(onClosed, sheetState = state) {
        Column(
            Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).imePadding().padding(start = 20.dp, end = 20.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            content(SheetActions(closing) {
                closing = true
                scope.launch { state.hide() }.invokeOnCompletion { onClosed() }
            })
        }
    }
}

@Composable
fun Input(
    label: String, value: String, max: Int, error: String? = null, hint: String? = null,
    type: KeyboardType = KeyboardType.Text, onChange: (String) -> Unit,
) = OutlinedTextField(
    value, { if (it.length <= max) onChange(it) }, Modifier.fillMaxWidth(), label = { Text(label) }, singleLine = true, isError = error != null,
    supportingText = (error ?: hint)?.let { { Text(it) } },
    keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences, keyboardType = type),
)

@Composable
fun <T> Choices(label: String, options: List<Pair<T, String>>, value: T, onPick: (T) -> Unit) = Column {
    Muted(label)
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
        Muted(label)
        OutlinedButton({ picking = true }, Modifier.fillMaxWidth()) { Text(value?.long() ?: "Pick a date") }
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

/** Title row of a screen; `onBack` makes it a page inside one. */
@Composable
fun ScreenTitle(title: String, subtitle: String? = null, onBack: (() -> Unit)? = null, action: @Composable () -> Unit = {}) = Row(
    Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
) {
    if (onBack != null) IconButton(onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Back") }
    Column(Modifier.weight(1f)) {
        Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
        subtitle?.let { Muted(it) }
    }
    action()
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
    Text(value, color = color, style = MaterialTheme.typography.titleLarge)
}
