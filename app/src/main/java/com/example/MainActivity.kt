package com.example

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddCircle
import androidx.compose.material.icons.filled.Apartment
import androidx.compose.material.icons.filled.Assignment
import androidx.compose.material.icons.filled.Diamond
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.outlined.AddCircleOutline
import androidx.compose.material.icons.outlined.Apartment
import androidx.compose.material.icons.outlined.Assignment
import androidx.compose.material.icons.outlined.Diamond
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavDestination.Companion.hasRoute
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute
import com.example.ui.CatalogUiState
import com.example.ui.MainViewModel
import com.example.ui.screens.AboutScreen
import com.example.ui.screens.AddPropertyScreen
import com.example.ui.screens.CatalogScreen
import com.example.ui.screens.PropertyDetailScreen
import com.example.ui.screens.RequestsScreen
import com.example.ui.screens.ValuationScreen
import com.example.ui.theme.BrandGold
import com.example.ui.theme.BrandGoldBright
import com.example.ui.theme.SemsarTalabakTheme
import kotlinx.serialization.Serializable

@Serializable data object CatalogRoute
@Serializable data object RequestsRoute
@Serializable data object AddPropertyRoute
@Serializable data object ValuationRoute
@Serializable data object AboutRoute
@Serializable data class PropertyDetailRoute(val slug: String)

private data class TopNavItem(
    val route: Any,
    val labelRes: Int,
    val selectedIcon: ImageVector,
    val unselectedIcon: ImageVector,
    val testTag: String
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                SemsarTalabakTheme {
                    SemsarApp()
                }
            }
        }
    }
}

@Composable
private fun SemsarApp(
    viewModel: MainViewModel = viewModel()
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentDest = backStackEntry?.destination

    val topLevelItems = listOf(
        TopNavItem(
            route = CatalogRoute,
            labelRes = R.string.nav_properties,
            selectedIcon = Icons.Filled.Apartment,
            unselectedIcon = Icons.Outlined.Apartment,
            testTag = "nav_catalog"
        ),
        TopNavItem(
            route = RequestsRoute,
            labelRes = R.string.nav_requests,
            selectedIcon = Icons.Filled.Assignment,
            unselectedIcon = Icons.Outlined.Assignment,
            testTag = "nav_requests"
        ),
        TopNavItem(
            route = AddPropertyRoute,
            labelRes = R.string.nav_add,
            selectedIcon = Icons.Filled.AddCircle,
            unselectedIcon = Icons.Outlined.AddCircleOutline,
            testTag = "nav_add"
        ),
        TopNavItem(
            route = ValuationRoute,
            labelRes = R.string.nav_valuation,
            selectedIcon = Icons.Filled.Diamond,
            unselectedIcon = Icons.Outlined.Diamond,
            testTag = "nav_valuation"
        ),
        TopNavItem(
            route = AboutRoute,
            labelRes = R.string.nav_about,
            selectedIcon = Icons.Filled.Info,
            unselectedIcon = Icons.Outlined.Info,
            testTag = "nav_about"
        )
    )

    val isDetailScreen = currentDest?.hasRoute<PropertyDetailRoute>() == true

    when (val state = uiState) {
        is CatalogUiState.Loading -> {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(MaterialTheme.colorScheme.background),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    CircularProgressIndicator(color = BrandGold)
                    Text(
                        text = "جارٍ تحميل عروض مدينة نصر...",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }

        is CatalogUiState.Error -> {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(MaterialTheme.colorScheme.background),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                    modifier = Modifier.padding(24.dp)
                ) {
                    Text(
                        text = state.message,
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.error
                    )
                    Button(onClick = { viewModel.loadData() }) {
                        Text("إعادة المحاولة")
                    }
                }
            }
        }

        is CatalogUiState.Success -> {
            Scaffold(
                containerColor = MaterialTheme.colorScheme.background,
                bottomBar = {
                    if (!isDetailScreen) {
                        NavigationBar(
                            containerColor = MaterialTheme.colorScheme.surfaceContainerLow,
                            tonalElevation = 4.dp
                        ) {
                            topLevelItems.forEach { item ->
                                val selected = when (item.route) {
                                    is CatalogRoute -> currentDest?.hasRoute<CatalogRoute>() == true
                                    is RequestsRoute -> currentDest?.hasRoute<RequestsRoute>() == true
                                    is AddPropertyRoute -> currentDest?.hasRoute<AddPropertyRoute>() == true
                                    is ValuationRoute -> currentDest?.hasRoute<ValuationRoute>() == true
                                    is AboutRoute -> currentDest?.hasRoute<AboutRoute>() == true
                                    else -> false
                                }
                                NavigationBarItem(
                                    selected = selected,
                                    onClick = {
                                        navController.navigate(item.route) {
                                            popUpTo(navController.graph.findStartDestination().id) {
                                                saveState = true
                                            }
                                            launchSingleTop = true
                                            restoreState = true
                                        }
                                    },
                                    icon = {
                                        Icon(
                                            imageVector = if (selected) item.selectedIcon else item.unselectedIcon,
                                            contentDescription = stringResource(item.labelRes)
                                        )
                                    },
                                    label = {
                                        Text(
                                            text = stringResource(item.labelRes),
                                            style = MaterialTheme.typography.labelSmall,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    },
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = BrandGoldBright,
                                        selectedTextColor = BrandGoldBright,
                                        indicatorColor = MaterialTheme.colorScheme.primaryContainer,
                                        unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                                        unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant
                                    ),
                                    modifier = Modifier.testTag(item.testTag)
                                )
                            }
                        }
                    }
                }
            ) { innerPadding ->
                NavHost(
                    navController = navController,
                    startDestination = CatalogRoute,
                    modifier = if (!isDetailScreen) Modifier.padding(bottom = innerPadding.calculateBottomPadding()) else Modifier
                ) {
                    composable<CatalogRoute> {
                        CatalogScreen(
                            state = state,
                            onSearchChange = viewModel::onSearchQueryChange,
                            onDealSelected = viewModel::onDealSelected,
                            onTypeSelected = viewModel::onTypeSelected,
                            onSegmentSelected = viewModel::onSegmentSelected,
                            onApplyAdvancedFilters = viewModel::onAdvancedFilterApply,
                            onResetFilters = viewModel::resetFilters,
                            onPropertyClick = { slug ->
                                navController.navigate(PropertyDetailRoute(slug))
                            },
                            onNavigateToValuation = {
                                navController.navigate(ValuationRoute) {
                                    popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            onNavigateToAdd = {
                                navController.navigate(AddPropertyRoute) {
                                    popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            }
                        )
                    }

                    composable<RequestsRoute> {
                        RequestsScreen(requests = state.requests)
                    }

                    composable<AddPropertyRoute> {
                        AddPropertyScreen(
                            onNavigateToValuation = {
                                navController.navigate(ValuationRoute) {
                                    popUpTo(navController.graph.findStartDestination().id) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            }
                        )
                    }

                    composable<ValuationRoute> {
                        ValuationScreen(
                            availableZones = state.availableZones,
                            input = state.valuationInput,
                            result = state.valuationResult,
                            onUpdateInput = viewModel::updateValuationInput
                        )
                    }

                    composable<AboutRoute> {
                        AboutScreen()
                    }

                    composable<PropertyDetailRoute> { entry ->
                        val route = entry.toRoute<PropertyDetailRoute>()
                        val property = viewModel.findPropertyBySlug(route.slug)
                        if (property != null) {
                            PropertyDetailScreen(
                                property = property,
                                relatedProperties = viewModel.findRelatedProperties(property),
                                audioController = viewModel.audioController,
                                onBack = { navController.popBackStack() },
                                onOpenProperty = { nextSlug ->
                                    navController.navigate(PropertyDetailRoute(nextSlug))
                                }
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(MaterialTheme.colorScheme.background),
                                contentAlignment = Alignment.Center
                            ) {
                                Text("لم يُعثر على العقار المطلوب.")
                            }
                        }
                    }
                }
            }
        }
    }
}
