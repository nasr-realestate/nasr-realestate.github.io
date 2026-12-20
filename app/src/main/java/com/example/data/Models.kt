package com.example.data

import kotlinx.serialization.Serializable

@Serializable
data class PropertyItem(
    val id: String = "",
    val slug: String = "",
    val title: String = "",
    val url: String = "",
    val transaction: String = "sale",
    val propertyType: String = "apartment",
    val location: String = "مدينة نصر",
    val zone: String = "",
    val price: String = "السعر عند التواصل",
    val priceNumeric: Long? = null,
    val priceIsMonthly: Boolean = false,
    val area: String = "",
    val areaNumeric: Double? = null,
    val roomsNumeric: Int? = null,
    val bathsNumeric: Int? = null,
    val floor: String = "",
    val finish: String = "",
    val furnished: String? = null,
    val description: String = "",
    val cardImageUrl: String = "",
    val imageUrl: String = "",
    val audioUrl: String = "",
    val status: String = "available",
    val availabilityStatus: String = "",
    val lastConfirmedAt: String = "",
    val datePosted: String = "",
    val inNasrCity: Boolean = true,
    val outOfAreaReasons: List<String> = emptyList(),
    val elite: Boolean = false,
    val segments: List<String> = emptyList(),
    val related: List<String> = emptyList(),
    val catalogRank: Int = 9999
) {
    val typeLabelAr: String
        get() = when (propertyType) {
            "villa" -> "دوبلكس/فيلا"
            "shop" -> "محل تجاري"
            "office" -> "مكتب/إداري"
            "clinic" -> "عيادة"
            "warehouse" -> "مخزن"
            else -> "شقة"
        }

    val dealLabelAr: String
        get() = if (transaction == "rent") "للإيجار" else "للبيع"

    val badgeLabelAr: String
        get() = "$typeLabelAr $dealLabelAr"

    val areaDisplayAr: String?
        get() = areaNumeric?.let {
            val formatted = if (it % 1.0 == 0.0) it.toInt().toString() else it.toString()
            "$formatted م²"
        } ?: area.takeIf { it.isNotBlank() }

    val pricePerSqm: Long?
        get() {
            val p = priceNumeric ?: return null
            val a = areaNumeric ?: return null
            if (a <= 0.0 || p <= 0L) return null
            return (p / a).toLong()
        }

    val furnishedLabelAr: String?
        get() = when (furnished?.lowercase()) {
            "furnished", "مفروش" -> "مفروش"
            "unfurnished", "فاضي", "غير مفروش" -> "غير مفروش"
            else -> furnished?.takeIf { it.isNotBlank() }
        }
}

@Serializable
data class LandingSegment(
    val key: String = "",
    val kind: String = "",
    val name: String = "",
    val short: String = "",
    val count: Int = 0
)

@Serializable
data class ClientRequest(
    val slug: String = "",
    val title: String = "",
    val description: String = "",
    val body: String = "",
    val date: String = "",
    val propertyType: String = "apartment",
    val location: String = "مدينة نصر",
    val budget: String = "",
    val budgetNum: Long? = null,
    val requirements: List<String> = emptyList()
) {
    val typeLabelAr: String
        get() = when (propertyType) {
            "shop" -> "محل تجاري"
            "office" -> "مقر إداري"
            "clinic" -> "عيادة"
            "villa" -> "فيلا/دوبلكس"
            else -> "شقة"
        }
}

enum class SortOption(val labelAr: String) {
    NEWEST("الأحدث"),
    PRICE_ASC("الأرخص سعرًا"),
    PRICE_DESC("الأغلى سعرًا"),
    AREA_DESC("الأكبر مساحة"),
    AREA_ASC("الأصغر مساحة"),
    ROOMS_DESC("الأكثر غرفًا")
}

data class PropertyFilter(
    val query: String = "",
    val deal: String = "", // "" | "sale" | "rent"
    val propertyType: String = "", // "" | "apartment" | "villa" | "shop" | "office" | "clinic"
    val segmentKey: String = "",
    val includeOutOfArea: Boolean = false,
    val minPrice: Long? = null,
    val maxPrice: Long? = null,
    val minArea: Double? = null,
    val maxArea: Double? = null,
    val minRooms: Int? = null,
    val sort: SortOption = SortOption.NEWEST
) {
    val hasActiveFilters: Boolean
        get() = query.isNotBlank() || deal.isNotEmpty() || propertyType.isNotEmpty() ||
            segmentKey.isNotEmpty() || includeOutOfArea ||
            minPrice != null || maxPrice != null || minArea != null || maxArea != null ||
            minRooms != null || sort != SortOption.NEWEST
}

data class ParsedArabicQuery(
    val inferredDeal: String? = null,
    val inferredType: String? = null,
    val inferredFurnished: String? = null,
    val inferredMinRooms: Int? = null,
    val inferredMaxPrice: Long? = null,
    val inferredMinPrice: Long? = null,
    val remainingTokens: List<String> = emptyList(),
    val summaryChips: List<String> = emptyList()
)
