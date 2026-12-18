package com.example.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json

class PropertyRepository(private val context: Context) {
    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    @Volatile
    private var cachedProperties: List<PropertyItem>? = null

    @Volatile
    private var cachedSegments: List<LandingSegment>? = null

    @Volatile
    private var cachedRequests: List<ClientRequest>? = null

    suspend fun getProperties(): List<PropertyItem> = withContext(Dispatchers.IO) {
        cachedProperties?.let { return@withContext it }
        val text = context.assets.open("properties.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
        val parsed = json.decodeFromString<List<PropertyItem>>(text)
        cachedProperties = parsed
        parsed
    }

    suspend fun getSegments(): List<LandingSegment> = withContext(Dispatchers.IO) {
        cachedSegments?.let { return@withContext it }
        val text = context.assets.open("segments.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
        val parsed = json.decodeFromString<List<LandingSegment>>(text)
        cachedSegments = parsed
        parsed
    }

    suspend fun getRequests(): List<ClientRequest> = withContext(Dispatchers.IO) {
        cachedRequests?.let { return@withContext it }
        val text = context.assets.open("requests.json").bufferedReader(Charsets.UTF_8).use { it.readText() }
        val parsed = json.decodeFromString<List<ClientRequest>>(text)
        cachedRequests = parsed
        parsed
    }

    fun filterProperties(
        all: List<PropertyItem>,
        filter: PropertyFilter
    ): Pair<List<PropertyItem>, ParsedArabicQuery> {
        val parsedQuery = ArabicSearchUtils.parseNaturalQuery(filter.query)

        val effectiveDeal = filter.deal.ifEmpty { parsedQuery.inferredDeal.orEmpty() }
        val effectiveType = filter.propertyType.ifEmpty { parsedQuery.inferredType.orEmpty() }
        val effectiveMinRooms = filter.minRooms ?: parsedQuery.inferredMinRooms
        val effectiveMinPrice = filter.minPrice ?: parsedQuery.inferredMinPrice
        val effectiveMaxPrice = filter.maxPrice ?: parsedQuery.inferredMaxPrice

        val filtered = all.filter { item ->
            if (!filter.includeOutOfArea && !item.inNasrCity) return@filter false
            if (effectiveDeal.isNotEmpty() && item.transaction != effectiveDeal) return@filter false
            if (effectiveType.isNotEmpty() && item.propertyType != effectiveType) return@filter false
            if (filter.segmentKey.isNotEmpty() && filter.segmentKey !in item.segments) return@filter false

            if (parsedQuery.inferredFurnished != null) {
                val f = item.furnished?.lowercase()
                if (parsedQuery.inferredFurnished == "furnished" && f != "furnished") return@filter false
                if (parsedQuery.inferredFurnished == "unfurnished" && f == "furnished") return@filter false
            }

            if (effectiveMinRooms != null) {
                val rooms = item.roomsNumeric ?: return@filter false
                if (rooms < effectiveMinRooms) return@filter false
            }

            if (effectiveMinPrice != null) {
                val p = item.priceNumeric ?: return@filter false
                if (p < effectiveMinPrice) return@filter false
            }
            if (effectiveMaxPrice != null) {
                val p = item.priceNumeric ?: return@filter false
                if (p > effectiveMaxPrice) return@filter false
            }

            if (filter.minArea != null) {
                val a = item.areaNumeric ?: return@filter false
                if (a < filter.minArea) return@filter false
            }
            if (filter.maxArea != null) {
                val a = item.areaNumeric ?: return@filter false
                if (a > filter.maxArea) return@filter false
            }

            if (parsedQuery.remainingTokens.isNotEmpty()) {
                val haystack = ArabicSearchUtils.normalizeArabic(
                    "${item.title} ${item.location} ${item.zone} ${item.description} ${item.finish} ${item.floor}"
                )
                if (!parsedQuery.remainingTokens.all { haystack.contains(it) }) {
                    return@filter false
                }
            }

            true
        }

        val sorted = when (filter.sort) {
            SortOption.NEWEST -> filtered.sortedWith(
                compareBy<PropertyItem> { if (it.inNasrCity) 0 else 1 }
                    .thenBy { it.catalogRank }
                    .thenByDescending { it.datePosted }
            )
            SortOption.PRICE_ASC -> filtered.sortedBy { it.priceNumeric ?: Long.MAX_VALUE }
            SortOption.PRICE_DESC -> filtered.sortedByDescending { it.priceNumeric ?: Long.MIN_VALUE }
            SortOption.AREA_DESC -> filtered.sortedByDescending { it.areaNumeric ?: -1.0 }
            SortOption.AREA_ASC -> filtered.sortedBy { it.areaNumeric ?: Double.MAX_VALUE }
            SortOption.ROOMS_DESC -> filtered.sortedByDescending { it.roomsNumeric ?: -1 }
        }

        return sorted to parsedQuery
    }
}
