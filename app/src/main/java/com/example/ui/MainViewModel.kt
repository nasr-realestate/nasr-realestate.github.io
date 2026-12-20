package com.example.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.ClientRequest
import com.example.data.LandingSegment
import com.example.data.ParsedArabicQuery
import com.example.data.PropertyFilter
import com.example.data.PropertyItem
import com.example.data.PropertyRepository
import com.example.data.SortOption
import com.example.data.ValuationEngine
import com.example.data.ValuationInput
import com.example.data.ValuationResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface CatalogUiState {
    data object Loading : CatalogUiState
    data class Success(
        val allProperties: List<PropertyItem>,
        val filteredProperties: List<PropertyItem>,
        val segments: List<LandingSegment>,
        val requests: List<ClientRequest>,
        val filter: PropertyFilter,
        val parsedQuery: ParsedArabicQuery,
        val availableZones: List<String>,
        val valuationInput: ValuationInput,
        val valuationResult: ValuationResult?
    ) : CatalogUiState
    data class Error(val message: String) : CatalogUiState
}

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = PropertyRepository(application.applicationContext)
    val audioController = AudioPlayerController(viewModelScope)

    private val _uiState = MutableStateFlow<CatalogUiState>(CatalogUiState.Loading)
    val uiState: StateFlow<CatalogUiState> = _uiState.asStateFlow()

    init {
        loadData()
    }

    fun loadData() {
        _uiState.value = CatalogUiState.Loading
        viewModelScope.launch {
            try {
                val properties = repository.getProperties()
                val segments = repository.getSegments()
                val requests = repository.getRequests()
                val zones = ValuationEngine.availableZones(properties)
                val initialFilter = PropertyFilter()
                val (filtered, parsed) = repository.filterProperties(properties, initialFilter)
                val initialValuationInput = ValuationInput()
                val initialValuationResult = ValuationEngine.calculate(properties, initialValuationInput)

                _uiState.value = CatalogUiState.Success(
                    allProperties = properties,
                    filteredProperties = filtered,
                    segments = segments,
                    requests = requests,
                    filter = initialFilter,
                    parsedQuery = parsed,
                    availableZones = zones,
                    valuationInput = initialValuationInput,
                    valuationResult = initialValuationResult
                )
            } catch (e: Exception) {
                _uiState.value = CatalogUiState.Error(
                    e.message ?: "تعذّر تحميل بيانات العقارات."
                )
            }
        }
    }

    private fun updateFilter(transform: (PropertyFilter) -> PropertyFilter) {
        _uiState.update { state ->
            if (state !is CatalogUiState.Success) return@update state
            val nextFilter = transform(state.filter)
            val (filtered, parsed) = repository.filterProperties(state.allProperties, nextFilter)
            state.copy(
                filter = nextFilter,
                filteredProperties = filtered,
                parsedQuery = parsed
            )
        }
    }

    fun onSearchQueryChange(query: String) = updateFilter { it.copy(query = query) }
    fun onDealSelected(deal: String) = updateFilter { it.copy(deal = deal) }
    fun onTypeSelected(type: String) = updateFilter { it.copy(propertyType = type) }
    fun onSegmentSelected(segmentKey: String) = updateFilter {
        it.copy(segmentKey = if (it.segmentKey == segmentKey) "" else segmentKey)
    }
    fun onSortSelected(sort: SortOption) = updateFilter { it.copy(sort = sort) }
    fun onIncludeOutOfAreaChange(include: Boolean) = updateFilter { it.copy(includeOutOfArea = include) }
    fun onAdvancedFilterApply(
        minPrice: Long?,
        maxPrice: Long?,
        minArea: Double?,
        maxArea: Double?,
        minRooms: Int?,
        sort: SortOption,
        includeOutOfArea: Boolean
    ) = updateFilter {
        it.copy(
            minPrice = minPrice,
            maxPrice = maxPrice,
            minArea = minArea,
            maxArea = maxArea,
            minRooms = minRooms,
            sort = sort,
            includeOutOfArea = includeOutOfArea
        )
    }

    fun resetFilters() = updateFilter { PropertyFilter() }

    fun updateValuationInput(transform: (ValuationInput) -> ValuationInput) {
        _uiState.update { state ->
            if (state !is CatalogUiState.Success) return@update state
            val nextInput = transform(state.valuationInput)
            val result = ValuationEngine.calculate(state.allProperties, nextInput)
            state.copy(
                valuationInput = nextInput,
                valuationResult = result
            )
        }
    }

    fun findPropertyBySlug(slug: String): PropertyItem? {
        val state = _uiState.value as? CatalogUiState.Success ?: return null
        return state.allProperties.firstOrNull { it.slug == slug }
    }

    fun findRelatedProperties(item: PropertyItem): List<PropertyItem> {
        val state = _uiState.value as? CatalogUiState.Success ?: return emptyList()
        val bySlug = state.allProperties.associateBy { it.slug }
        val explicit = item.related.mapNotNull { bySlug[it] }
        if (explicit.isNotEmpty()) return explicit
        return state.allProperties
            .filter { it.slug != item.slug && it.inNasrCity && it.transaction == item.transaction && it.propertyType == item.propertyType }
            .take(4)
    }

    override fun onCleared() {
        super.onCleared()
        audioController.stop()
    }
}
