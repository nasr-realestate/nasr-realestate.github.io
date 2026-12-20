package com.example.data

import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.roundToLong

enum class ConfidenceLevel(val labelAr: String) {
    HIGH("عالية"),
    MEDIUM("متوسطة"),
    LOW("منخفضة")
}

data class ValuationInput(
    val transaction: String = "sale", // "sale" | "rent"
    val propertyType: String = "apartment", // "apartment" | "villa" | "shop" | "office"
    val zone: String = WHOLE_CITY_LABEL,
    val areaSqm: Double? = null,
    val rentCondition: String = "all" // "all" | "furnished" | "unfurnished"
) {
    companion object {
        const val WHOLE_CITY_LABEL = "مدينة نصر (ككل)"
    }
}

data class ValuationResult(
    val sampleCount: Int,
    val confidence: ConfidenceLevel,
    val metricIsPerSqm: Boolean,
    val median: Long,
    val p25: Long,
    val p75: Long,
    val min: Long,
    val max: Long,
    val estimatedTotalMedian: Long? = null,
    val estimatedTotalP25: Long? = null,
    val estimatedTotalP75: Long? = null,
    val effectiveZone: String,
    val requestedZone: String,
    val fallbackUsed: Boolean,
    val fallbackReason: String? = null
)

/**
 * Implements the valuation rules from _worker/valuation-worker.js:
 * 1) Median is the central indicator.
 * 2) P25 -> P75 is the core market range.
 * 3) Min / Max are observed sample bounds.
 * 4) Confidence: >=30 high, 10-29 medium, <10 low.
 * 5) Transparent fallback to Nasr City whole-city sample when sub-zone has <3 listings.
 * 6) Asking prices only (not closing prices).
 */
object ValuationEngine {
    private const val MIN_SUBZONE_SAMPLE = 3

    fun availableZones(properties: List<PropertyItem>): List<String> {
        val counts = properties
            .filter { it.inNasrCity && it.zone.isNotBlank() }
            .groupingBy { it.zone }
            .eachCount()
            .filterValues { it >= 2 }
            .entries
            .sortedByDescending { it.value }
            .map { it.key }
        return listOf(ValuationInput.WHOLE_CITY_LABEL) + counts
    }

    fun calculate(properties: List<PropertyItem>, input: ValuationInput): ValuationResult? {
        val inCity = properties.filter {
            it.inNasrCity &&
                it.transaction == input.transaction &&
                it.propertyType == input.propertyType &&
                it.priceNumeric != null &&
                it.priceNumeric > 0L
        }

        val conditionFiltered = if (input.transaction == "rent" && input.rentCondition != "all") {
            inCity.filter {
                when (input.rentCondition) {
                    "furnished" -> it.furnished == "furnished"
                    "unfurnished" -> it.furnished != "furnished"
                    else -> true
                }
            }
        } else {
            inCity
        }

        val basePool = if (conditionFiltered.size >= MIN_SUBZONE_SAMPLE) conditionFiltered else inCity

        val isWholeCity = input.zone == ValuationInput.WHOLE_CITY_LABEL
        val normReq = ArabicSearchUtils.normalizeArabic(input.zone)

        val zoneMatches = if (isWholeCity) {
            basePool
        } else {
            basePool.filter {
                ArabicSearchUtils.normalizeArabic(it.zone).contains(normReq) ||
                    ArabicSearchUtils.normalizeArabic(it.location).contains(normReq)
            }
        }

        val useFallback = !isWholeCity && zoneMatches.size < MIN_SUBZONE_SAMPLE
        val finalSample = if (useFallback) basePool else zoneMatches

        val usePerSqm = input.transaction == "sale"
        val values = finalSample.mapNotNull { item ->
            val p = item.priceNumeric ?: return@mapNotNull null
            if (usePerSqm) {
                val a = item.areaNumeric ?: return@mapNotNull null
                if (a <= 0.0) return@mapNotNull null
                (p / a)
            } else {
                p.toDouble()
            }
        }.sorted()

        if (values.isEmpty()) return null

        val med = percentile(values, 0.50).roundToLong()
        val p25 = percentile(values, 0.25).roundToLong()
        val p75 = percentile(values, 0.75).roundToLong()
        val min = values.first().roundToLong()
        val max = values.last().roundToLong()

        val confidence = when {
            values.size >= 30 -> ConfidenceLevel.HIGH
            values.size >= 10 -> ConfidenceLevel.MEDIUM
            else -> ConfidenceLevel.LOW
        }

        val area = input.areaSqm?.takeIf { it > 0.0 }
        val totalMedian = if (usePerSqm && area != null) (med * area).roundToLong() else null
        val totalP25 = if (usePerSqm && area != null) (p25 * area).roundToLong() else null
        val totalP75 = if (usePerSqm && area != null) (p75 * area).roundToLong() else null

        val fallbackReason = if (useFallback) {
            "عدد العروض المسجّلة في «${input.zone}» غير كافٍ (${zoneMatches.size} عرض)، فاستُخدمت عينة «مدينة نصر (ككل)» الحقيقية بشفافية."
        } else null

        return ValuationResult(
            sampleCount = values.size,
            confidence = confidence,
            metricIsPerSqm = usePerSqm,
            median = med,
            p25 = p25,
            p75 = p75,
            min = min,
            max = max,
            estimatedTotalMedian = totalMedian,
            estimatedTotalP25 = totalP25,
            estimatedTotalP75 = totalP75,
            effectiveZone = if (useFallback || isWholeCity) ValuationInput.WHOLE_CITY_LABEL else input.zone,
            requestedZone = input.zone,
            fallbackUsed = useFallback,
            fallbackReason = fallbackReason
        )
    }

    private fun percentile(sorted: List<Double>, p: Double): Double {
        if (sorted.isEmpty()) return 0.0
        if (sorted.size == 1) return sorted[0]
        val pos = p * (sorted.size - 1)
        val lower = floor(pos).toInt()
        val upper = ceil(pos).toInt()
        val weight = pos - lower
        return sorted[lower] * (1.0 - weight) + sorted[upper] * weight
    }
}
